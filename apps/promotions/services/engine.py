"""
The central Promotion Engine (Phase 19 spec sections 41-43, 63) — the
ONE place eligibility is decided and a discount is computed, reused
identically by the `/promotions/validate/` preview endpoint, the Sales/
POS confirm-time signal, and (eventually) a future e-commerce checkout.
Nothing outside this module ever computes a discount number.

`evaluate_promotions()` is a PURE, READ-ONLY function — it never writes
to the database, never consumes usage, and never raises for an ordinary
"this promotion doesn't apply" outcome (that's recorded in
`PromotionCalculationResult.rejected`, not an exception). This is what
lets the exact same function safely back a stateless preview endpoint
(section 28/64) and the authoritative, usage-consuming confirm-time path
(`services/usage.py`) without any duplicated eligibility logic.

DETERMINISTIC ORDERING (spec section 24): candidates are always sorted
`-priority, created_at, pk` — never left to incidental DB ordering.

STACKING (spec sections 25-26): a running `exclusive_locked` flag means
once ANY exclusive promotion has been applied, nothing else in the same
evaluation can join it; conversely an exclusive promotion is itself
rejected if anything has already applied. STACKABLE promotions simply
keep applying, highest priority first, until the candidate list is
exhausted — this is the full stacking algorithm; there is no separate
"resolve conflicts" pass because the single ordered walk already
resolves them.

OVERRIDE (spec sections 55-56): `override_promotion_ids` bypasses only
the SOFT, business-judgment conditions this function itself would
otherwise reject on — target-scope mismatch, minimum-order-amount,
minimum-quantity. It can NEVER resurrect a promotion `_candidate_
promotions()` didn't even consider (wrong status/time-window/business/
currency/channel) and never bypasses a coupon's own validity, usage
limits, or an already-locked exclusivity — those are hard invariants,
checked identically whether or not the promotion is forced. The caller
(the view) is responsible for confirming the actor actually holds
`promotions.promotion.override` before ever populating this argument.
"""

from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal

from django.db.models import Q
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from ..models import ApplicationLevel, BranchScope, ChannelScope, CustomerScope, Promotion, PromotionStatus, PromotionType, StackingPolicy, TargetScope

FOUR_PLACES = Decimal("0.0001")


def _round(value):
    return Decimal(value).quantize(FOUR_PLACES, rounding=ROUND_HALF_UP)


@dataclass
class EligibilityLine:
    """A channel-neutral view of "one thing being purchased" — built
    either from a real `SalesOrderLine` (confirm time) or from a raw
    product/variant/quantity payload (preview time). `key` is whatever
    the caller wants back to map a computed discount onto its own line
    representation (a `SalesOrderLine.pk`, or a plain list index)."""

    key: str
    product: object
    variant: object
    quantity: Decimal
    line_subtotal: Decimal


@dataclass
class AppliedPromotion:
    promotion: Promotion
    coupon: object = None
    discount_amount: Decimal = Decimal("0")
    line_discounts: dict = field(default_factory=dict)
    is_override: bool = False


@dataclass
class RejectedPromotion:
    promotion: Promotion
    reason: str


@dataclass
class PromotionCalculationResult:
    applied: list
    rejected: list
    total_discount: Decimal
    final_subtotal: Decimal


def _candidate_promotions(*, business, channel, at):
    queryset = (
        Promotion.objects.filter(business=business, status=PromotionStatus.ACTIVE, start_at__lte=at)
        .filter(Q(end_at__isnull=True) | Q(end_at__gte=at))
        .filter(Q(channel_scope=ChannelScope.ALL) | Q(channel_scope=channel))
        .prefetch_related(
            "product_targets", "variant_targets", "category_targets", "brand_targets",
            "customer_targets", "customer_group_targets", "branch_targets", "coupons",
        )
    )
    return sorted(queryset, key=lambda p: (-p.priority, p.created_at, p.pk))


def _promotion_matches_branch(promotion, branch):
    if promotion.branch_scope == BranchScope.ALL_BRANCHES:
        return True
    if branch is None:
        return False
    return any(t.branch_id == branch.id for t in promotion.branch_targets.all())


def _promotion_matches_customer(promotion, customer):
    if promotion.customer_scope == CustomerScope.ALL_CUSTOMERS:
        return True
    # A customer-specific promotion requires a known customer (spec section 14).
    if customer is None:
        return False
    if promotion.customer_scope == CustomerScope.SPECIFIC_CUSTOMERS:
        return any(t.customer_id == customer.id for t in promotion.customer_targets.all())
    if promotion.customer_scope == CustomerScope.CUSTOMER_GROUP:
        return customer.customer_group_id is not None and any(
            t.customer_group_id == customer.customer_group_id for t in promotion.customer_group_targets.all()
        )
    return False


def _line_matches_target(promotion, line):
    scope = promotion.target_scope
    if scope == TargetScope.ALL_PRODUCTS:
        return True
    if scope == TargetScope.SPECIFIC_PRODUCTS:
        return any(t.product_id == line.product.id for t in promotion.product_targets.all())
    if scope == TargetScope.SPECIFIC_VARIANTS:
        return line.variant is not None and any(t.variant_id == line.variant.id for t in promotion.variant_targets.all())
    if scope == TargetScope.SPECIFIC_CATEGORIES:
        return line.product.category_id is not None and any(
            t.category_id == line.product.category_id for t in promotion.category_targets.all()
        )
    if scope == TargetScope.SPECIFIC_BRANDS:
        return line.product.brand_id is not None and any(t.brand_id == line.product.brand_id for t in promotion.brand_targets.all())
    return False


def _eligible_lines(promotion, lines):
    return [line for line in lines if _line_matches_target(promotion, line)]


def _matching_coupon(promotion, coupon_code):
    if not coupon_code:
        return None
    normalized = coupon_code.strip().upper()
    for coupon in promotion.coupons.all():
        if coupon.code == normalized:
            return coupon
    return None


def _validate_coupon_state(coupon, at):
    if not coupon.is_active:
        raise ApplicationError(f"Coupon '{coupon.code}' is not active.")
    if coupon.starts_at and at < coupon.starts_at:
        raise ApplicationError(f"Coupon '{coupon.code}' is not yet valid.")
    if coupon.expires_at and at > coupon.expires_at:
        raise ApplicationError(f"Coupon '{coupon.code}' has expired.")
    if coupon.usage_limit is not None and coupon.usage_count >= coupon.usage_limit:
        raise ApplicationError(f"Coupon '{coupon.code}' has reached its usage limit.")


def _usage_available(promotion, customer):
    from ..models import PromotionUsage

    if promotion.usage_limit is not None and promotion.usage_count >= promotion.usage_limit:
        return False
    if promotion.usage_limit_per_customer is not None and customer is not None:
        used = PromotionUsage.objects.filter(promotion=promotion, customer=customer, is_reversed=False).count()
        if used >= promotion.usage_limit_per_customer:
            return False
    return True


def _coupon_customer_usage_available(coupon, customer):
    from ..models import PromotionUsage

    if coupon.usage_limit_per_customer is None or customer is None:
        return True
    used = PromotionUsage.objects.filter(coupon=coupon, customer=customer, is_reversed=False).count()
    return used < coupon.usage_limit_per_customer


def _distribute_discount(discount, eligible_lines):
    """Splits `discount` across `eligible_lines` proportionally to each
    line's own subtotal share, guaranteeing the shares sum to EXACTLY
    `discount` (the last line, in a stable `key` order, absorbs whatever
    rounding remainder is left) — never independently rounded per line in
    a way that could drift from the total actually charged (spec section
    52)."""
    total_basis = sum((line.line_subtotal for line in eligible_lines), Decimal("0"))
    if total_basis <= 0:
        return {}
    ordered = sorted(eligible_lines, key=lambda line: line.key)
    shares = {}
    running = Decimal("0")
    for index, line in enumerate(ordered):
        if index == len(ordered) - 1:
            shares[line.key] = discount - running
        else:
            share = _round(discount * line.line_subtotal / total_basis)
            shares[line.key] = share
            running += share
    return shares


def _calculate_discount(promotion, eligible_amount):
    if promotion.promotion_type == PromotionType.PERCENTAGE_DISCOUNT:
        discount = _round(eligible_amount * promotion.percentage / Decimal("100"))
        if promotion.maximum_discount_amount is not None:
            discount = min(discount, promotion.maximum_discount_amount)
    elif promotion.promotion_type == PromotionType.FIXED_AMOUNT_DISCOUNT:
        discount = promotion.fixed_amount
    else:
        raise ApplicationError(f"Promotion type '{promotion.promotion_type}' is not supported in this phase.")
    return min(discount, eligible_amount) if eligible_amount > 0 else Decimal("0")


def evaluate_promotions(
    *,
    business,
    lines,
    customer=None,
    branch=None,
    channel=ChannelScope.ALL,
    coupon_code=None,
    currency,
    order_subtotal=None,
    override_promotion_ids=None,
    at=None,
):
    """Read-only. Returns a `PromotionCalculationResult` — never raises
    for an individual promotion's ineligibility (that's `rejected`)."""
    at = at or timezone.now()
    override_ids = set(override_promotion_ids or [])
    order_subtotal = order_subtotal if order_subtotal is not None else sum((line.line_subtotal for line in lines), Decimal("0"))

    applied = []
    rejected = []
    exclusive_locked = False

    for promotion in _candidate_promotions(business=business, channel=channel, at=at):
        is_forced = promotion.pk in override_ids
        try:
            if promotion.currency != currency:
                raise ApplicationError("This promotion's currency does not match the order's currency.")
            if not _promotion_matches_branch(promotion, branch):
                raise ApplicationError("Not available for this branch.")
            if not _promotion_matches_customer(promotion, customer):
                raise ApplicationError("Not eligible for this customer.")

            coupon = _matching_coupon(promotion, coupon_code)
            if promotion.requires_coupon and coupon is None:
                raise ApplicationError("A valid coupon code is required for this promotion.")
            if coupon is not None:
                _validate_coupon_state(coupon, at)
                if not _coupon_customer_usage_available(coupon, customer):
                    raise ApplicationError(f"Coupon '{coupon.code}' has already been used by this customer.")

            if not _usage_available(promotion, customer):
                raise ApplicationError("This promotion has reached its usage limit.")

            if exclusive_locked:
                raise ApplicationError("Cannot combine with an already-applied exclusive promotion.")
            if applied and promotion.stacking_policy == StackingPolicy.EXCLUSIVE:
                raise ApplicationError("This promotion cannot be combined with promotions already applied.")

            eligible_lines = _eligible_lines(promotion, lines)
            if not eligible_lines and not is_forced:
                raise ApplicationError("No eligible items in this order.")

            eligible_amount = sum((line.line_subtotal for line in eligible_lines), Decimal("0"))
            eligible_quantity = sum((line.quantity for line in eligible_lines), Decimal("0"))

            if not is_forced:
                if order_subtotal < promotion.minimum_order_amount:
                    raise ApplicationError("Order does not meet the minimum order amount.")
                if eligible_quantity < promotion.minimum_quantity:
                    raise ApplicationError("Order does not meet the minimum eligible quantity.")

            if promotion.application_level == ApplicationLevel.ORDER_LEVEL or not eligible_lines:
                basis = eligible_amount if eligible_lines else order_subtotal
                discount = _calculate_discount(promotion, basis)
                line_discounts = {}
            else:
                discount = _calculate_discount(promotion, eligible_amount)
                line_discounts = _distribute_discount(discount, eligible_lines)

            if discount <= 0:
                raise ApplicationError("Computed discount is zero.")

            applied.append(
                AppliedPromotion(promotion=promotion, coupon=coupon, discount_amount=discount, line_discounts=line_discounts, is_override=is_forced)
            )
            if promotion.stacking_policy == StackingPolicy.EXCLUSIVE:
                exclusive_locked = True
        except ApplicationError as exc:
            rejected.append(RejectedPromotion(promotion=promotion, reason=str(exc)))

    total_discount = sum((item.discount_amount for item in applied), Decimal("0"))
    final_subtotal = max(order_subtotal - total_discount, Decimal("0"))
    return PromotionCalculationResult(applied=applied, rejected=rejected, total_discount=total_discount, final_subtotal=final_subtotal)

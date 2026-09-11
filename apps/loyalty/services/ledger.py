"""
The ONE place a `LoyaltyPointTransaction` is ever created and a
`LoyaltyAccount`'s stored balance fields are ever written (Phase 20 spec
sections 15-19, 32-33). Every other service in this app (earning,
redemption, adjustments, expiration, return reversal) calls
`_post_transaction()` rather than touching `LoyaltyAccount.points_balance`
or constructing a `LoyaltyPointTransaction` directly — this is what
makes "the ledger IS the source of truth, the balance is only ever a
projection of it" (spec section 18) actually true rather than aspirational.

CONCURRENCY (spec section 32): `_post_transaction()` always operates on
a `LoyaltyAccount` row already `select_for_update()`-locked by its
caller (every public function below re-fetches and locks before calling
it) — two simultaneous redemptions against the same account can never
both read the same starting balance.

IDEMPOTENCY (spec section 33): relies on `LoyaltyPointTransaction`'s own
`UniqueConstraint(loyalty_account, reference_type, reference_id,
transaction_type)` — `_post_transaction()` catches the resulting
`IntegrityError` and treats it as "already posted, return the existing
row" rather than surfacing a 500, so a retried request is always safe.
"""

from django.db import IntegrityError, transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from ..models import LoyaltyAccount, LoyaltyPointTransaction, PointTransactionType


def lock_account(loyalty_account):
    return LoyaltyAccount.objects.select_for_update().get(pk=loyalty_account.pk)


@transaction.atomic
def _post_transaction(
    *,
    account,
    transaction_type,
    points,
    reference_type="",
    reference_id="",
    description="",
    source_amount=None,
    expires_at=None,
    created_by=None,
):
    """`account` MUST already be a `select_for_update()`-locked row (see
    module docstring). Returns the posted `LoyaltyPointTransaction` —
    either newly created, or the pre-existing one from an idempotent
    retry."""
    if reference_id:
        existing = LoyaltyPointTransaction.objects.filter(
            loyalty_account=account, reference_type=reference_type, reference_id=str(reference_id), transaction_type=transaction_type
        ).first()
        if existing is not None:
            return existing

    new_balance = account.points_balance + points
    if new_balance < 0:
        raise ApplicationError("This action would take the loyalty account balance below zero.")

    try:
        with transaction.atomic():
            txn = LoyaltyPointTransaction.objects.create(
                business=account.business,
                loyalty_account=account,
                transaction_type=transaction_type,
                points=points,
                balance_after=new_balance,
                source_amount=source_amount,
                reference_type=reference_type,
                reference_id=str(reference_id) if reference_id else "",
                description=description,
                expires_at=expires_at,
                created_by=created_by,
            )
    except IntegrityError:
        # Lost the idempotency race to a concurrent identical request —
        # the row now exists; return it rather than double-posting.
        return LoyaltyPointTransaction.objects.get(
            loyalty_account=account, reference_type=reference_type, reference_id=str(reference_id), transaction_type=transaction_type
        )

    account.points_balance = new_balance
    if transaction_type in PointTransactionType.positive_types():
        account.lifetime_points_earned += points
    elif transaction_type == PointTransactionType.REDEEM:
        account.lifetime_points_redeemed += -points
    elif transaction_type == PointTransactionType.REVERSAL and points < 0:
        # The only REVERSAL this app ever posts undoes a prior EARN
        # (return-driven — see services/returns.py): the points that
        # were never really kept should not count toward tier
        # qualification either. Never goes below zero.
        account.lifetime_points_earned = max(0, account.lifetime_points_earned + points)
    account.last_activity_at = timezone.now()
    account.save(update_fields=["points_balance", "lifetime_points_earned", "lifetime_points_redeemed", "last_activity_at", "updated_at"])

    from .tiers import update_customer_tier

    update_customer_tier(account=account)
    return txn


def reconcile_loyalty_balance(*, account):
    """Sums the immutable ledger and compares it to the stored
    projection (spec section 48) — a read-only diagnostic, never a
    silent auto-correction of the stored balance."""
    from django.db.models import Sum

    ledger_balance = account.transactions.aggregate(total=Sum("points"))["total"] or 0
    return {
        "stored_balance": account.points_balance,
        "ledger_balance": ledger_balance,
        "matches": ledger_balance == account.points_balance,
    }

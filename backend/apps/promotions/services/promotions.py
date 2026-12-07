"""
Promotion CRUD + lifecycle (Phase 19 spec sections 6-9, 46-47). Lifecycle
is a small, explicit transition map — same discipline as every other
lifecycle in this project (`VALID_SO_TRANSITIONS`, `VALID_EXPENSE_
TRANSITIONS`, `VALID_EMPLOYMENT_TRANSITIONS`) — and only ever writes the
4 stored `PromotionStatus` values (see `models/promotion.py`'s own
docstring for why SCHEDULED/EXPIRED are never among them).
"""

import logging

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from ..models import CustomerScope, Promotion, PromotionStatus, PromotionType, TargetScope, BranchScope

logger = logging.getLogger("erpfornepal.promotions")

# Once a promotion has ever been activated (status has left DRAFT), its
# commercial identity is frozen — only these fields stay editable, the
# same "progressively less editable" discipline `Expense.ALWAYS_
# EDITABLE_FIELDS` already established. Editing `percentage`/
# `fixed_amount`/`promotion_type`/`currency`/targeting after real
# customers may already be relying on the published terms would silently
# change what a still-valid coupon in someone's hand actually does.
RESTRICTED_AFTER_ACTIVATION_FIELDS = {"promotion_type", "percentage", "fixed_amount", "currency", "target_scope", "customer_scope", "branch_scope"}

VALID_PROMOTION_TRANSITIONS = {
    PromotionStatus.DRAFT: {PromotionStatus.ACTIVE, PromotionStatus.ARCHIVED},
    PromotionStatus.ACTIVE: {PromotionStatus.PAUSED, PromotionStatus.ARCHIVED},
    PromotionStatus.PAUSED: {PromotionStatus.ACTIVE, PromotionStatus.ARCHIVED},
    PromotionStatus.ARCHIVED: set(),
}


def _validate_targets_configured(promotion):
    """Spec's own implicit requirement: a promotion whose scope names a
    specific set of things (products/customers/branches) must actually
    have at least one before it can go live — an empty SPECIFIC_* scope
    would otherwise silently match nothing forever."""
    target_relations = {
        TargetScope.SPECIFIC_PRODUCTS: promotion.product_targets,
        TargetScope.SPECIFIC_VARIANTS: promotion.variant_targets,
        TargetScope.SPECIFIC_CATEGORIES: promotion.category_targets,
        TargetScope.SPECIFIC_BRANDS: promotion.brand_targets,
    }
    relation = target_relations.get(promotion.target_scope)
    if relation is not None and not relation.exists():
        raise ApplicationError(f"'{promotion.target_scope}' requires at least one target to be attached first.")

    customer_relations = {
        CustomerScope.SPECIFIC_CUSTOMERS: promotion.customer_targets,
        CustomerScope.CUSTOMER_GROUP: promotion.customer_group_targets,
    }
    relation = customer_relations.get(promotion.customer_scope)
    if relation is not None and not relation.exists():
        raise ApplicationError(f"'{promotion.customer_scope}' requires at least one customer target to be attached first.")

    if promotion.branch_scope == BranchScope.SPECIFIC_BRANCHES and not promotion.branch_targets.exists():
        raise ApplicationError("'specific_branches' requires at least one branch target to be attached first.")


@transaction.atomic
def create_promotion(*, tenant, business, created_by=None, promotion_type, **fields):
    if promotion_type not in PromotionType.implemented_types():
        raise ApplicationError(f"Promotion type '{promotion_type}' is not supported yet in this phase.")
    if business.tenant_id != tenant.id:
        raise ApplicationError("This business does not belong to the current tenant.")

    promotion = Promotion(business=business, promotion_type=promotion_type, created_by=created_by, updated_by=created_by, **fields)
    promotion.full_clean()
    promotion.save()
    logger.info("promotions.promotion_created", extra={"promotion_id": promotion.pk, "tenant_id": tenant.pk})
    return promotion


@transaction.atomic
def update_promotion(*, promotion, updated_by=None, **fields):
    if promotion.status == PromotionStatus.ARCHIVED:
        raise ApplicationError("An archived promotion cannot be modified.")
    if promotion.status != PromotionStatus.DRAFT:
        restricted = set(fields) & RESTRICTED_AFTER_ACTIVATION_FIELDS
        if restricted:
            raise ApplicationError(f"{', '.join(sorted(restricted))} cannot change once a promotion has been activated.")

    for field, value in fields.items():
        setattr(promotion, field, value)
    promotion.updated_by = updated_by
    promotion.full_clean()
    promotion.save()
    logger.info("promotions.promotion_updated", extra={"promotion_id": promotion.pk})
    return promotion


def _transition(promotion, new_status):
    allowed = VALID_PROMOTION_TRANSITIONS.get(promotion.status, set())
    if new_status not in allowed:
        raise ApplicationError(f"Cannot move a promotion from '{promotion.status}' to '{new_status}'.")


@transaction.atomic
def activate_promotion(*, promotion, actor=None):
    _transition(promotion, PromotionStatus.ACTIVE)
    _validate_targets_configured(promotion)
    if promotion.end_at is not None and promotion.end_at <= timezone.now():
        raise ApplicationError("Cannot activate a promotion whose end date is already in the past.")
    promotion.status = PromotionStatus.ACTIVE
    promotion.updated_by = actor
    promotion.save(update_fields=["status", "updated_by", "updated_at"])
    logger.info("promotions.promotion_activated", extra={"promotion_id": promotion.pk})
    return promotion


@transaction.atomic
def pause_promotion(*, promotion, actor=None):
    _transition(promotion, PromotionStatus.PAUSED)
    promotion.status = PromotionStatus.PAUSED
    promotion.updated_by = actor
    promotion.save(update_fields=["status", "updated_by", "updated_at"])
    logger.info("promotions.promotion_paused", extra={"promotion_id": promotion.pk})
    return promotion


@transaction.atomic
def archive_promotion(*, promotion, actor=None):
    _transition(promotion, PromotionStatus.ARCHIVED)
    promotion.status = PromotionStatus.ARCHIVED
    promotion.updated_by = actor
    promotion.save(update_fields=["status", "updated_by", "updated_at"])
    logger.info("promotions.promotion_archived", extra={"promotion_id": promotion.pk})
    return promotion


@transaction.atomic
def delete_promotion(*, promotion):
    if promotion.usages.exists():
        raise ApplicationError("Cannot delete a promotion that has already been used — archive it instead.")
    promotion.delete()

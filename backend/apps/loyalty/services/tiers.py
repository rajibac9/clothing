"""
Tier CRUD + tier CALCULATION (Phase 20 spec sections 12-14, 40-41) are
kept in one module since calculation reads directly from CRUD's own
model. Calculation is lifetime-points-only — see `LoyaltyTier`'s own
module docstring for why.
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import LoyaltyTier

logger = logging.getLogger("erpfornepal.loyalty")


@transaction.atomic
def create_loyalty_tier(*, program, name, code, **fields):
    tier = LoyaltyTier(program=program, name=name, code=code, **fields)
    tier.full_clean()
    tier.save()
    logger.info("loyalty.tier_created", extra={"tier_id": tier.pk, "program_id": program.pk})
    return tier


@transaction.atomic
def update_loyalty_tier(*, tier, **fields):
    for field, value in fields.items():
        setattr(tier, field, value)
    tier.full_clean()
    tier.save()
    logger.info("loyalty.tier_updated", extra={"tier_id": tier.pk})
    return tier


@transaction.atomic
def delete_loyalty_tier(*, tier):
    if tier.accounts.exists():
        raise ApplicationError("Cannot delete a tier that customer accounts currently hold — deactivate it instead.")
    tier.delete()


def calculate_tier(*, program, lifetime_points):
    """Pure function: the highest active tier whose threshold the given
    lifetime-points value meets, or None. Never queries `LoyaltyAccount`
    itself — callers pass the number explicitly so this stays testable
    and reusable from a preview context."""
    tier = (
        LoyaltyTier.objects.filter(program=program, is_active=True, minimum_lifetime_points__lte=lifetime_points)
        .order_by("-minimum_lifetime_points")
        .first()
    )
    return tier


def update_customer_tier(*, account):
    """Recalculates and, if changed, persists `account.current_tier`
    from its CURRENT `lifetime_points_earned` (spec section 40 — never
    from the current balance, so redeeming points never downgrades a
    tier, spec section 41). Called automatically after every ledger
    post — see services/ledger.py."""
    new_tier = calculate_tier(program=account.program, lifetime_points=account.lifetime_points_earned)
    new_tier_id = new_tier.pk if new_tier is not None else None
    if new_tier_id == account.current_tier_id:
        return account
    old_tier_id = account.current_tier_id
    account.current_tier = new_tier
    account.save(update_fields=["current_tier", "updated_at"])
    logger.info("loyalty.tier_changed", extra={"account_id": account.pk, "old_tier_id": old_tier_id, "new_tier_id": new_tier.pk})
    return account

"""
LoyaltyAccount enrollment/lifecycle (Phase 20 spec sections 8-11, 60).
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import LoyaltyAccount, LoyaltyAccountStatus
from .numbering import next_loyalty_account_number

logger = logging.getLogger("erpfornepal.loyalty")


@transaction.atomic
def enroll_customer(*, tenant, business, customer, program, created_by=None):
    """Spec section 9-10: a Customer may exist with no loyalty account at
    all; one is created only through this explicit call, never
    automatically for an anonymous/walk-in sale (no `Customer` row to
    attach it to in the first place)."""
    if customer.tenant_id != tenant.id:
        raise ApplicationError("This customer does not belong to the current tenant.")
    if program.business_id != business.id:
        raise ApplicationError("This program does not belong to the current business.")
    if not program.is_active:
        raise ApplicationError("Cannot enroll into an inactive loyalty program.")
    if LoyaltyAccount.objects.filter(customer=customer, program=program).exists():
        raise ApplicationError("This customer is already enrolled in this loyalty program.")

    account = LoyaltyAccount(
        business=business, customer=customer, program=program,
        account_number=next_loyalty_account_number(tenant=tenant), created_by=created_by,
    )
    account.full_clean()
    account.save()
    logger.info("loyalty.account_created", extra={"account_id": account.pk, "customer_id": customer.pk, "program_id": program.pk})
    return account


VALID_ACCOUNT_TRANSITIONS = {
    LoyaltyAccountStatus.ACTIVE: {LoyaltyAccountStatus.SUSPENDED, LoyaltyAccountStatus.CLOSED},
    LoyaltyAccountStatus.SUSPENDED: {LoyaltyAccountStatus.ACTIVE, LoyaltyAccountStatus.CLOSED},
    LoyaltyAccountStatus.CLOSED: set(),
}


def _transition(account, new_status):
    allowed = VALID_ACCOUNT_TRANSITIONS.get(account.status, set())
    if new_status not in allowed:
        raise ApplicationError(f"Cannot move a loyalty account from '{account.status}' to '{new_status}'.")


@transaction.atomic
def suspend_loyalty_account(*, account, actor=None):
    _transition(account, LoyaltyAccountStatus.SUSPENDED)
    account.status = LoyaltyAccountStatus.SUSPENDED
    account.save(update_fields=["status", "updated_at"])
    logger.info("loyalty.account_suspended", extra={"account_id": account.pk})
    return account


@transaction.atomic
def reactivate_loyalty_account(*, account, actor=None):
    _transition(account, LoyaltyAccountStatus.ACTIVE)
    account.status = LoyaltyAccountStatus.ACTIVE
    account.save(update_fields=["status", "updated_at"])
    logger.info("loyalty.account_reactivated", extra={"account_id": account.pk})
    return account


@transaction.atomic
def close_loyalty_account(*, account, actor=None):
    _transition(account, LoyaltyAccountStatus.CLOSED)
    account.status = LoyaltyAccountStatus.CLOSED
    account.save(update_fields=["status", "updated_at"])
    logger.info("loyalty.account_closed", extra={"account_id": account.pk})
    return account

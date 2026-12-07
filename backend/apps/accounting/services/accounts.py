"""Account (Chart of Accounts) service layer (Phase 17 spec sections 5-8)."""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import Account, NORMAL_BALANCE_BY_ACCOUNT_TYPE

logger = logging.getLogger("erpfornepal.accounting")


def _check_code_unique(business, code, *, exclude_pk=None):
    qs = Account.objects.filter(business=business, code__iexact=code)
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.exists():
        raise ApplicationError(f"An account with code '{code}' already exists in this business.")


def _validate_no_cycle(*, account_pk, parent):
    node = parent
    seen = set()
    while node is not None:
        if node.pk == account_pk:
            raise ApplicationError("This would create a circular account hierarchy.")
        if node.pk in seen:
            break
        seen.add(node.pk)
        node = node.parent


@transaction.atomic
def create_account(*, business, code, name, account_type, parent=None, **fields):
    _check_code_unique(business, code)
    if parent is not None:
        if parent.business_id != business.id:
            raise ApplicationError("This parent account does not belong to the current business.")
        _validate_no_cycle(account_pk=None, parent=parent)

    # Normal balance is ALWAYS derived from account_type — never
    # client-settable (spec section 7).
    fields.pop("normal_balance", None)
    account = Account(
        business=business, code=code, name=name, account_type=account_type, parent=parent,
        normal_balance=NORMAL_BALANCE_BY_ACCOUNT_TYPE[account_type], **fields,
    )
    account.full_clean(exclude=["business", "normal_balance"])
    account.save()
    logger.info("accounting.account_created", extra={"account_id": account.pk, "business_id": business.pk})
    return account


@transaction.atomic
def update_account(*, account, code=..., parent=..., **fields):
    if code is not ...:
        _check_code_unique(account.business, code, exclude_pk=account.pk)
        account.code = code
    if parent is not ...:
        if parent is not None:
            if parent.business_id != account.business_id:
                raise ApplicationError("This parent account does not belong to the current business.")
            _validate_no_cycle(account_pk=account.pk, parent=parent)
        account.parent = parent

    if "allow_posting" in fields and fields["allow_posting"] is False and account.allow_posting is True:
        if account.journal_lines.exists():
            raise ApplicationError("Cannot turn a posting account with existing journal lines into a header account.")

    for field, value in fields.items():
        setattr(account, field, value)
    account.full_clean(exclude=["business", "normal_balance"])
    account.save()
    logger.info("accounting.account_updated", extra={"account_id": account.pk})
    return account


@transaction.atomic
def deactivate_account(*, account):
    account.is_active = False
    account.save(update_fields=["is_active", "updated_at"])
    logger.info("accounting.account_deactivated", extra={"account_id": account.pk})
    return account


@transaction.atomic
def activate_account(*, account):
    account.is_active = True
    account.save(update_fields=["is_active", "updated_at"])
    logger.info("accounting.account_activated", extra={"account_id": account.pk})
    return account

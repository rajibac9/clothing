"""AccountingAccountMapping service layer (Phase 17 spec section 19)."""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import AccountingAccountMapping

logger = logging.getLogger("erpfornepal.accounting")


def get_mapped_account(*, tenant, mapping_type):
    """The ONE place any automatic posting service resolves 'which
    account do I debit/credit for X' — never a hard-coded account code
    anywhere else in this app (spec's own central instruction)."""
    mapping = AccountingAccountMapping.objects.filter(tenant=tenant, mapping_type=mapping_type, is_active=True).select_related("account").first()
    if mapping is None:
        raise ApplicationError(f"No active account mapping configured for '{mapping_type}' — set one up before this can post automatically.")
    if not mapping.account.is_active:
        raise ApplicationError(f"The account mapped to '{mapping_type}' ('{mapping.account.name}') is not active.")
    return mapping.account


@transaction.atomic
def set_account_mapping(*, tenant, mapping_type, account):
    if account.business.tenant_id != tenant.id:
        raise ApplicationError("This account does not belong to the current tenant.")
    if not account.allow_posting:
        raise ApplicationError(f"'{account.name}' is a header account and cannot receive postings — choose a posting account.")

    mapping, _created = AccountingAccountMapping.objects.update_or_create(
        tenant=tenant, mapping_type=mapping_type, defaults={"account": account, "is_active": True},
    )
    logger.info("accounting.mapping_set", extra={"mapping_id": mapping.pk, "mapping_type": mapping_type, "tenant_id": tenant.pk})
    return mapping


@transaction.atomic
def deactivate_account_mapping(*, mapping):
    mapping.is_active = False
    mapping.save(update_fields=["is_active", "updated_at"])
    logger.info("accounting.mapping_deactivated", extra={"mapping_id": mapping.pk})
    return mapping

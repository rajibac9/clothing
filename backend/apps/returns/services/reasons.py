"""ReturnReason service layer — mirrors apps.payments.services.payment_methods
exactly (system/tenant-custom split, same immutability guard)."""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import ReturnReason

logger = logging.getLogger("erpfornepal.returns")


def _check_code_unique(tenant, code, *, exclude_pk=None):
    qs = ReturnReason.objects.filter(tenant=tenant, code__iexact=code)
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.exists():
        raise ApplicationError(f"A return reason with code '{code}' already exists in this tenant.")


@transaction.atomic
def create_return_reason(*, tenant, name, code, **fields):
    _check_code_unique(tenant, code)
    reason = ReturnReason(tenant=tenant, name=name, code=code, **fields)
    reason.full_clean(exclude=["tenant"])
    reason.save()
    logger.info("returns.reason_created", extra={"reason_id": reason.pk, "tenant_id": tenant.pk})
    return reason


@transaction.atomic
def update_return_reason(*, reason, code=..., **fields):
    if reason.is_system:
        raise ApplicationError("System return reasons cannot be modified.")
    if code is not ...:
        _check_code_unique(reason.tenant, code, exclude_pk=reason.pk)
        reason.code = code
    for field, value in fields.items():
        setattr(reason, field, value)
    reason.full_clean(exclude=["tenant"])
    reason.save()
    logger.info("returns.reason_updated", extra={"reason_id": reason.pk})
    return reason


@transaction.atomic
def deactivate_return_reason(*, reason):
    if reason.is_system:
        raise ApplicationError("System return reasons cannot be modified.")
    reason.is_active = False
    reason.save(update_fields=["is_active", "updated_at"])
    logger.info("returns.reason_deactivated", extra={"reason_id": reason.pk})
    return reason


@transaction.atomic
def activate_return_reason(*, reason):
    if reason.is_system:
        raise ApplicationError("System return reasons cannot be modified.")
    reason.is_active = True
    reason.save(update_fields=["is_active", "updated_at"])
    logger.info("returns.reason_activated", extra={"reason_id": reason.pk})
    return reason

"""PaymentMethod service layer — mirrors apps.products.services.UnitService's
tenant-custom-vs-system split exactly."""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import PaymentMethod

logger = logging.getLogger("erpfornepal.payments")


def _check_code_unique(tenant, code, *, exclude_pk=None):
    qs = PaymentMethod.objects.filter(tenant=tenant, code__iexact=code)
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.exists():
        raise ApplicationError(f"A payment method with code '{code}' already exists in this tenant.")


@transaction.atomic
def create_payment_method(*, tenant, name, code, **fields):
    _check_code_unique(tenant, code)
    method = PaymentMethod(tenant=tenant, name=name, code=code, **fields)
    method.full_clean(exclude=["tenant"])
    method.save()
    logger.info("payments.method_created", extra={"method_id": method.pk, "tenant_id": tenant.pk})
    return method


@transaction.atomic
def update_payment_method(*, method, code=..., **fields):
    if method.is_system:
        raise ApplicationError("System payment methods cannot be modified.")
    if code is not ...:
        _check_code_unique(method.tenant, code, exclude_pk=method.pk)
        method.code = code
    for field, value in fields.items():
        setattr(method, field, value)
    method.full_clean(exclude=["tenant"])
    method.save()
    logger.info("payments.method_updated", extra={"method_id": method.pk})
    return method


@transaction.atomic
def activate_payment_method(*, method):
    if method.is_system:
        raise ApplicationError("System payment methods cannot be modified.")
    method.is_active = True
    method.save(update_fields=["is_active", "updated_at"])
    logger.info("payments.method_activated", extra={"method_id": method.pk})
    return method


@transaction.atomic
def deactivate_payment_method(*, method):
    if method.is_system:
        raise ApplicationError("System payment methods cannot be modified.")
    method.is_active = False
    method.save(update_fields=["is_active", "updated_at"])
    logger.info("payments.method_deactivated", extra={"method_id": method.pk})
    return method

"""PaymentProvider service layer."""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import PaymentProvider

logger = logging.getLogger("erpfornepal.payments")


def _check_code_unique(tenant, code, *, exclude_pk=None):
    qs = PaymentProvider.objects.filter(tenant=tenant, code__iexact=code)
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.exists():
        raise ApplicationError(f"A payment provider with code '{code}' already exists in this tenant.")


@transaction.atomic
def create_provider(*, tenant, name, code, **fields):
    _check_code_unique(tenant, code)
    provider = PaymentProvider(tenant=tenant, name=name, code=code, **fields)
    provider.full_clean(exclude=["tenant"])
    provider.save()
    logger.info("payments.provider_created", extra={"provider_id": provider.pk, "tenant_id": tenant.pk})
    return provider


@transaction.atomic
def update_provider(*, provider, code=..., **fields):
    if code is not ...:
        _check_code_unique(provider.tenant, code, exclude_pk=provider.pk)
        provider.code = code
    for field, value in fields.items():
        setattr(provider, field, value)
    provider.full_clean(exclude=["tenant"])
    provider.save()
    logger.info("payments.provider_updated", extra={"provider_id": provider.pk})
    return provider


@transaction.atomic
def deactivate_provider(*, provider):
    provider.is_active = False
    provider.save(update_fields=["is_active", "updated_at"])
    logger.info("payments.provider_deactivated", extra={"provider_id": provider.pk})
    return provider

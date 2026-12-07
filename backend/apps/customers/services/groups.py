"""
CustomerGroup service layer (Phase 11 spec sections 10, 24, 39).
Explicit case-insensitive uniqueness pre-checks for BOTH `code` and
`name` ahead of the DB's own expression-based `UniqueConstraint`s —
Django's Python-level unique validation doesn't reliably cover
`Lower(...)`-based constraints (Development Rule 22).
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import CustomerGroup

logger = logging.getLogger("erpfornepal.customers")


def _check_unique(tenant, *, code=None, name=None, exclude_pk=None):
    if code:
        qs = CustomerGroup.objects.filter(tenant=tenant, code__iexact=code)
        if exclude_pk is not None:
            qs = qs.exclude(pk=exclude_pk)
        if qs.exists():
            raise ApplicationError(f"A customer group with code '{code}' already exists in this tenant.")
    if name:
        qs = CustomerGroup.objects.filter(tenant=tenant, name__iexact=name)
        if exclude_pk is not None:
            qs = qs.exclude(pk=exclude_pk)
        if qs.exists():
            raise ApplicationError(f"A customer group named '{name}' already exists in this tenant.")


@transaction.atomic
def create_customer_group(*, tenant, name, code, **fields):
    _check_unique(tenant, code=code, name=name)
    group = CustomerGroup(tenant=tenant, name=name, code=code, **fields)
    group.full_clean(exclude=["tenant"])
    group.save()
    logger.info("customers.group_created", extra={"group_id": group.pk, "tenant_id": tenant.pk})
    return group


@transaction.atomic
def update_customer_group(*, group, code=..., name=..., **fields):
    _check_unique(group.tenant, code=code if code is not ... else None, name=name if name is not ... else None, exclude_pk=group.pk)
    if code is not ...:
        group.code = code
    if name is not ...:
        group.name = name
    for field, value in fields.items():
        setattr(group, field, value)
    group.full_clean(exclude=["tenant"])
    group.save()
    logger.info("customers.group_updated", extra={"group_id": group.pk})
    return group


@transaction.atomic
def deactivate_customer_group(*, group):
    """Never hard-deleted (spec section 39) — historical customers keep
    their `customer_group` FK intact (PROTECT means a group can never be
    hard-deleted out from under them anyway)."""
    group.is_active = False
    group.save(update_fields=["is_active", "updated_at"])
    logger.info("customers.group_deactivated", extra={"group_id": group.pk})
    return group


@transaction.atomic
def activate_customer_group(*, group):
    group.is_active = True
    group.save(update_fields=["is_active", "updated_at"])
    logger.info("customers.group_activated", extra={"group_id": group.pk})
    return group

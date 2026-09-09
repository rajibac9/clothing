"""
CustomerAddress service layer — same atomic primary-promotion shape as
apps.suppliers.services.addresses, scoped one level narrower: clearing
the old primary happens per (customer, address_type), matching this
model's own type-scoped primary rule (see models/address.py's
docstring).
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import CustomerAddress

logger = logging.getLogger("erpfornepal.customers")


@transaction.atomic
def add_customer_address(*, customer, is_primary=False, **fields):
    address = CustomerAddress(customer=customer, **fields)
    address.full_clean()
    address.save()
    if is_primary:
        set_primary_address(customer=customer, address=address)
    logger.info("customers.address_created", extra={"address_id": address.pk, "customer_id": customer.pk})
    return address


@transaction.atomic
def update_customer_address(*, address, **fields):
    promote = fields.pop("is_primary", None)
    for field, value in fields.items():
        setattr(address, field, value)
    address.full_clean()
    address.save()
    if promote:
        address = set_primary_address(customer=address.customer, address=address)
    logger.info("customers.address_updated", extra={"address_id": address.pk})
    return address


@transaction.atomic
def set_primary_address(*, customer, address):
    if address.customer_id != customer.id:
        raise ApplicationError("This address does not belong to the given customer.")
    if not address.is_active:
        raise ApplicationError("An inactive address cannot be made primary.")
    CustomerAddress.objects.filter(customer=customer, address_type=address.address_type, is_primary=True).exclude(
        pk=address.pk
    ).update(is_primary=False)
    if not address.is_primary:
        address.is_primary = True
        address.save(update_fields=["is_primary"])
    logger.info(
        "customers.primary_address_changed",
        extra={"customer_id": customer.pk, "address_id": address.pk, "address_type": address.address_type},
    )
    return address


@transaction.atomic
def deactivate_customer_address(*, address):
    address.is_active = False
    address.is_primary = False
    address.save(update_fields=["is_active", "is_primary"])
    logger.info("customers.address_deactivated", extra={"address_id": address.pk})
    return address


@transaction.atomic
def activate_customer_address(*, address):
    address.is_active = True
    address.save(update_fields=["is_active"])
    logger.info("customers.address_activated", extra={"address_id": address.pk})
    return address

"""
SupplierAddress service layer — mirrors services/contacts.py's shape
exactly (same primary-promotion pattern, same reasoning). See that
module's docstring.
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import SupplierAddress

logger = logging.getLogger("erpfornepal.suppliers")


class SupplierAddressService:
    @staticmethod
    @transaction.atomic
    def add_address(*, supplier, is_primary=False, **fields):
        address = SupplierAddress(supplier=supplier, **fields)
        address.full_clean()
        address.save()
        if is_primary:
            SupplierAddressService.set_primary_address(supplier=supplier, address=address)
        logger.info("suppliers.address_created", extra={"address_id": address.pk, "supplier_id": supplier.pk})
        return address

    @staticmethod
    @transaction.atomic
    def update_address(*, address, **fields):
        promote = fields.pop("is_primary", None)
        for field, value in fields.items():
            setattr(address, field, value)
        address.full_clean()
        address.save()
        if promote:
            address = SupplierAddressService.set_primary_address(supplier=address.supplier, address=address)
        logger.info("suppliers.address_updated", extra={"address_id": address.pk})
        return address

    @staticmethod
    @transaction.atomic
    def set_primary_address(*, supplier, address):
        if address.supplier_id != supplier.id:
            raise ApplicationError("This address does not belong to the given supplier.")
        if not address.is_active:
            raise ApplicationError("An inactive address cannot be made primary.")
        SupplierAddress.objects.filter(supplier=supplier, is_primary=True).exclude(pk=address.pk).update(is_primary=False)
        if not address.is_primary:
            address.is_primary = True
            address.save(update_fields=["is_primary"])
        logger.info("suppliers.primary_address_changed", extra={"supplier_id": supplier.pk, "address_id": address.pk})
        return address

    @staticmethod
    @transaction.atomic
    def deactivate_address(*, address):
        address.is_active = False
        address.is_primary = False
        address.save(update_fields=["is_active", "is_primary"])
        logger.info("suppliers.address_deactivated", extra={"address_id": address.pk})
        return address

    @staticmethod
    @transaction.atomic
    def activate_address(*, address):
        address.is_active = True
        address.save(update_fields=["is_active"])
        logger.info("suppliers.address_activated", extra={"address_id": address.pk})
        return address

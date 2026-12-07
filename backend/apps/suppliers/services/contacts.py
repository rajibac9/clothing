"""
SupplierContact service layer (Phase 09 spec sections 8-9, 37). Primary
contact promotion mirrors WarehouseService.set_default_warehouse and
ProductService.set_primary_image exactly: clear the old primary in its
own statement FIRST, so the partial unique constraint is never checked
against two primary rows at once mid-transaction.
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import SupplierContact

logger = logging.getLogger("erpfornepal.suppliers")


class SupplierContactService:
    @staticmethod
    @transaction.atomic
    def add_contact(*, supplier, first_name, is_primary=False, **fields):
        contact = SupplierContact(supplier=supplier, first_name=first_name, **fields)
        contact.full_clean()
        contact.save()
        if is_primary:
            SupplierContactService.set_primary_contact(supplier=supplier, contact=contact)
        logger.info("suppliers.contact_created", extra={"contact_id": contact.pk, "supplier_id": supplier.pk})
        return contact

    @staticmethod
    @transaction.atomic
    def update_contact(*, contact, **fields):
        promote = fields.pop("is_primary", None)
        for field, value in fields.items():
            setattr(contact, field, value)
        contact.full_clean()
        contact.save()
        if promote:
            contact = SupplierContactService.set_primary_contact(supplier=contact.supplier, contact=contact)
        logger.info("suppliers.contact_updated", extra={"contact_id": contact.pk})
        return contact

    @staticmethod
    @transaction.atomic
    def set_primary_contact(*, supplier, contact):
        if contact.supplier_id != supplier.id:
            raise ApplicationError("This contact does not belong to the given supplier.")
        if not contact.is_active:
            raise ApplicationError("An inactive contact cannot be made primary.")
        SupplierContact.objects.filter(supplier=supplier, is_primary=True).exclude(pk=contact.pk).update(is_primary=False)
        if not contact.is_primary:
            contact.is_primary = True
            contact.save(update_fields=["is_primary"])
        logger.info("suppliers.primary_contact_changed", extra={"supplier_id": supplier.pk, "contact_id": contact.pk})
        return contact

    @staticmethod
    @transaction.atomic
    def deactivate_contact(*, contact):
        contact.is_active = False
        # Deactivating the current primary clears the flag too (no
        # auto-promotion of a replacement — the same deliberate human
        # decision Branch/Warehouse's own default-clearing makes).
        contact.is_primary = False
        contact.save(update_fields=["is_active", "is_primary"])
        logger.info("suppliers.contact_deactivated", extra={"contact_id": contact.pk})
        return contact

    @staticmethod
    @transaction.atomic
    def activate_contact(*, contact):
        contact.is_active = True
        contact.save(update_fields=["is_active"])
        logger.info("suppliers.contact_activated", extra={"contact_id": contact.pk})
        return contact

"""
EmergencyContact service layer. Never logs the contact's own
phone/email/address values (spec's own explicit privacy instruction) —
only ids.
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import EmergencyContact

logger = logging.getLogger("erpfornepal.employees")


@transaction.atomic
def add_emergency_contact(*, employee, is_primary=False, **fields):
    contact = EmergencyContact(employee=employee, **fields)
    contact.full_clean()
    contact.save()
    if is_primary:
        set_primary_emergency_contact(employee=employee, contact=contact)
    logger.info("employees.emergency_contact_changed", extra={"contact_id": contact.pk, "employee_id": employee.pk, "action": "created"})
    return contact


@transaction.atomic
def update_emergency_contact(*, contact, **fields):
    promote = fields.pop("is_primary", None)
    for field, value in fields.items():
        setattr(contact, field, value)
    contact.full_clean()
    contact.save()
    if promote:
        contact = set_primary_emergency_contact(employee=contact.employee, contact=contact)
    logger.info("employees.emergency_contact_changed", extra={"contact_id": contact.pk, "action": "updated"})
    return contact


@transaction.atomic
def set_primary_emergency_contact(*, employee, contact):
    if contact.employee_id != employee.id:
        raise ApplicationError("This contact does not belong to the given employee.")
    if not contact.is_active:
        raise ApplicationError("An inactive contact cannot be made primary.")
    EmergencyContact.objects.filter(employee=employee, is_primary=True).exclude(pk=contact.pk).update(is_primary=False)
    if not contact.is_primary:
        contact.is_primary = True
        contact.save(update_fields=["is_primary"])
    logger.info("employees.emergency_contact_changed", extra={"employee_id": employee.pk, "contact_id": contact.pk, "action": "set_primary"})
    return contact


@transaction.atomic
def deactivate_emergency_contact(*, contact):
    contact.is_active = False
    contact.is_primary = False
    contact.save(update_fields=["is_active", "is_primary"])
    logger.info("employees.emergency_contact_changed", extra={"contact_id": contact.pk, "action": "deactivated"})
    return contact

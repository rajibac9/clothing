"""EmployeeAddress service layer — same atomic primary-promotion shape
as apps.customers.services.addresses, scoped per (employee, address_type)."""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import EmployeeAddress

logger = logging.getLogger("erpfornepal.employees")


@transaction.atomic
def add_employee_address(*, employee, is_primary=False, **fields):
    address = EmployeeAddress(employee=employee, **fields)
    address.full_clean()
    address.save()
    if is_primary:
        set_primary_address(employee=employee, address=address)
    logger.info("employees.address_created", extra={"address_id": address.pk, "employee_id": employee.pk})
    return address


@transaction.atomic
def update_employee_address(*, address, **fields):
    promote = fields.pop("is_primary", None)
    for field, value in fields.items():
        setattr(address, field, value)
    address.full_clean()
    address.save()
    if promote:
        address = set_primary_address(employee=address.employee, address=address)
    logger.info("employees.address_updated", extra={"address_id": address.pk})
    return address


@transaction.atomic
def set_primary_address(*, employee, address):
    if address.employee_id != employee.id:
        raise ApplicationError("This address does not belong to the given employee.")
    if not address.is_active:
        raise ApplicationError("An inactive address cannot be made primary.")
    EmployeeAddress.objects.filter(employee=employee, address_type=address.address_type, is_primary=True).exclude(pk=address.pk).update(is_primary=False)
    if not address.is_primary:
        address.is_primary = True
        address.save(update_fields=["is_primary"])
    logger.info("employees.address_changed", extra={"employee_id": employee.pk, "address_id": address.pk})
    return address


@transaction.atomic
def deactivate_employee_address(*, address):
    address.is_active = False
    address.is_primary = False
    address.save(update_fields=["is_active", "is_primary"])
    logger.info("employees.address_deactivated", extra={"address_id": address.pk})
    return address

"""
EmployeeAddress (Phase 18 spec section 16) — mirrors
`apps.customers.models.CustomerAddress` exactly: a plain `models.Model`
(tenant reached via `employee.business.tenant`, never its own direct
column — the same choice `SalesOrderLine`/`ExpenseAttachment` already
make for a line/sub-record that's never queried independently of its
owner), and the identical one-active-primary-PER-TYPE constraint
technique (an employee may have one primary HOME address and a
separate primary WORK address at once).
"""

from django.db import models

from common.validators import COUNTRY_CODE_VALIDATOR

from .choices import EmployeeAddressType


class EmployeeAddress(models.Model):
    employee = models.ForeignKey("employees.Employee", on_delete=models.CASCADE, related_name="addresses")

    address_type = models.CharField(max_length=10, choices=EmployeeAddressType.choices, default=EmployeeAddressType.HOME)
    label = models.CharField(max_length=100, blank=True)

    address_line_1 = models.CharField(max_length=255, blank=True)
    address_line_2 = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=100, blank=True)
    state_province = models.CharField(max_length=100, blank=True)
    postal_code = models.CharField(max_length=20, blank=True)
    country = models.CharField(max_length=2, blank=True, validators=[COUNTRY_CODE_VALIDATOR])

    is_primary = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["employee_id", "address_type", "-is_primary"]
        constraints = [
            models.UniqueConstraint(
                fields=["employee", "address_type"],
                condition=models.Q(is_primary=True, is_active=True),
                name="unique_active_primary_address_per_employee_per_type",
            ),
        ]
        indexes = [models.Index(fields=["employee", "is_active"])]

    def __str__(self):
        return f"{self.get_address_type_display()} — {self.employee_id}"

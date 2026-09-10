"""
EmployeeCompensationProfile (Phase 18 spec section 19) — the minimal
foundation spec explicitly asks be considered, deliberately kept this
small. NO salary calculation, deductions, payslips, overtime, bonuses,
or payroll journals exist anywhere in this app, and none were added —
this is a single effective-dated FACT ("this employee's base salary,
as of this date, is this amount"), nothing more. A future Payroll phase
is the one that would ever compute anything FROM this data.

Highly sensitive (spec's own repeated emphasis) — gated behind its own
`employees.compensation.*` permission, entirely separate from
`employees.employee.view`, so viewing an employee's basic profile never
implies seeing their pay.
"""

from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from common.validators import CURRENCY_CODE_VALIDATOR


class EmployeeCompensationProfile(models.Model):
    employee = models.ForeignKey("employees.Employee", on_delete=models.CASCADE, related_name="compensation_profiles")

    base_salary = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(0)])
    currency = models.CharField(max_length=3, validators=[CURRENCY_CODE_VALIDATOR])

    effective_from = models.DateField()
    effective_to = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    notes = models.TextField(blank=True)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["employee_id", "-effective_from"]
        constraints = [
            models.UniqueConstraint(
                fields=["employee"], condition=models.Q(is_active=True),
                name="unique_active_compensation_profile_per_employee",
            ),
            models.CheckConstraint(condition=models.Q(base_salary__gte=0), name="compensation_base_salary_non_negative"),
        ]
        indexes = [models.Index(fields=["employee", "is_active"])]

    def __str__(self):
        return f"Compensation for {self.employee_id} from {self.effective_from}"

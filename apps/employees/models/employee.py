"""
Employee (Phase 18 spec sections 3-4, 6-15). "The workforce identity" —
never a login, never a job title's permission grant, never a customer
payee. See this module's own docstring sections below for the three
domain-separation decisions the spec itself calls out as critical.

BUSINESS OWNERSHIP: `BusinessOwnedModel` — the Development Rule 53
exception (`Expense`/`Account`/`FiscalYear`/`JournalEntry` already
established this), needed here for the exact same reason: branch/
warehouse assignment consistency validation (spec section 27) is
meaningless without a real `business` column to compare against.

EMPLOYEE != USER != JOB POSITION != RBAC ROLE (spec section 3, the
phase's own central rule):
  - `user` is OPTIONAL and never auto-created/deleted — an Employee can
    exist purely as an HR record with no login at all, and a User can
    exist with no Employee record (every existing tenant owner/staff
    account from Phases 01-17 has no Employee row and none is needed).
    See `services/user_linking.py` for the two explicit link/unlink
    services — nothing here ever touches `TenantMembershipRole`.
  - `position` (`JobPosition`) is a pure HR/organizational label with
    ZERO relationship to `apps.roles.Permission`/`Role` — changing an
    employee's job title never changes what they can do in the ERP.

MANAGER HIERARCHY: self-referential, validated for cycles in the
SERVICE layer (`services/employees.py:_validate_no_cycle()`, the exact
same "walk the chain, reject a cycle" shape `Department.parent`/
`Account.parent`/`ExpenseCategory.parent` already use) — never left to
the frontend (spec's own explicit warning).

LIFECYCLE (spec section 32): `employment_status` moves through a
strictly linear one-way graph via five named services only
(`activate_employee()`/`suspend_employee()`/`terminate_employee()`/
`resign_employee()`/`retire_employee()`) — never a direct
`PATCH {"employment_status": ...}`. `is_active` is a separate, stored,
denormalized flag kept in sync by those same services (cheap to filter
on directly, the same "store what's expensive to recompute on every
read" reasoning `PurchaseOrder`'s own money-total fields already use)
— TERMINATED/RESIGNED/RETIRED/INACTIVE all set it False, everything
else leaves it True.

NO SENSITIVE DATA WITHOUT A REASON (spec section 6/23): `date_of_birth`,
personal `email`/`phone` are all genuinely optional (`blank=True`) —
nothing here is collected merely because a spec's suggested field list
mentioned it.
"""

import uuid

from django.core.exceptions import ValidationError
from django.db import models

from apps.businesses.models import BusinessOwnedModel

from .choices import EmploymentStatus, EmploymentType, Gender


class Employee(BusinessOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    employee_number = models.CharField(max_length=32, editable=False, help_text="Server-generated (see services/numbering.py).")

    # Optional login link (spec section 10) — NEVER auto-created/deleted;
    # see services/user_linking.py for the only two ways this changes.
    user = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="employee_records",
    )

    first_name = models.CharField(max_length=100)
    middle_name = models.CharField(max_length=100, blank=True)
    last_name = models.CharField(max_length=100)
    display_name = models.CharField(max_length=255, blank=True, help_text="Defaults to the full name if left blank.")

    gender = models.CharField(max_length=15, choices=Gender.choices, default=Gender.UNSPECIFIED, blank=True)
    date_of_birth = models.DateField(null=True, blank=True)

    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    mobile_phone = models.CharField(max_length=30, blank=True)
    profile_photo = models.URLField(
        blank=True, help_text="URL-referenced, mirroring ProductImage/ExpenseAttachment — see this app's own README section.",
    )

    department = models.ForeignKey("employees.Department", null=True, blank=True, on_delete=models.PROTECT, related_name="employees")
    position = models.ForeignKey("employees.JobPosition", null=True, blank=True, on_delete=models.PROTECT, related_name="employees")
    manager = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="direct_reports")

    branch = models.ForeignKey("branches.Branch", null=True, blank=True, on_delete=models.PROTECT, related_name="employees")
    warehouse = models.ForeignKey("warehouses.Warehouse", null=True, blank=True, on_delete=models.PROTECT, related_name="employees")

    employment_type = models.CharField(max_length=15, choices=EmploymentType.choices, default=EmploymentType.FULL_TIME)
    employment_status = models.CharField(max_length=15, choices=EmploymentStatus.choices, default=EmploymentStatus.ACTIVE, db_index=True)

    hire_date = models.DateField()
    probation_end_date = models.DateField(null=True, blank=True)
    termination_date = models.DateField(null=True, blank=True)
    termination_reason = models.CharField(max_length=255, blank=True)

    notes = models.TextField(blank=True)
    is_active = models.BooleanField(default=True, db_index=True)

    status_changed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    status_changed_at = models.DateTimeField(null=True, blank=True)

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["business", "employee_number"], name="unique_employee_number_per_business"),
            models.UniqueConstraint(
                fields=["business", "user"], condition=models.Q(user__isnull=False), name="unique_user_per_business_employee",
            ),
        ]
        indexes = [
            models.Index(fields=["business", "employment_status"]),
            models.Index(fields=["business", "is_active"]),
            models.Index(fields=["employee_number"]),
            models.Index(fields=["department"]),
            models.Index(fields=["position"]),
            models.Index(fields=["manager"]),
            models.Index(fields=["branch"]),
            models.Index(fields=["warehouse"]),
        ]

    def __str__(self):
        return f"{self.employee_number} — {self.display_name or self.full_name}"

    def save(self, *args, **kwargs):
        if not self.display_name:
            self.display_name = self.full_name
        super().save(*args, **kwargs)

    def clean(self):
        super().clean()
        if self.manager_id and self.pk and self.manager_id == self.pk:
            raise ValidationError({"manager": "An employee cannot be their own manager."})

    @property
    def full_name(self):
        parts = [self.first_name, self.middle_name, self.last_name]
        return " ".join(p for p in parts if p)

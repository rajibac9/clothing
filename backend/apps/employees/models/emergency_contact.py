"""
EmergencyContact (Phase 18 spec section 17). One primary contact
OVERALL per employee (unlike `EmployeeAddress`'s per-type primary) —
there's no natural "type" to scope multiple simultaneous primaries by
here, just "who do we call first". Sensitive by nature (spec's own
explicit privacy warning) — protected at the RBAC layer
(`employees.emergency_contact.*`), never logged with its actual
phone/address values (see services/emergency_contacts.py).
"""

from django.db import models


class EmergencyContact(models.Model):
    employee = models.ForeignKey("employees.Employee", on_delete=models.CASCADE, related_name="emergency_contacts")

    name = models.CharField(max_length=255)
    relationship = models.CharField(max_length=100, blank=True, help_text="Free text, e.g. 'Spouse', 'Parent' — never a fixed enum.")

    phone = models.CharField(max_length=30, blank=True)
    alternate_phone = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    address = models.TextField(blank=True)

    is_primary = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["employee_id", "-is_primary"]
        constraints = [
            models.UniqueConstraint(
                fields=["employee"], condition=models.Q(is_primary=True, is_active=True),
                name="unique_active_primary_emergency_contact_per_employee",
            ),
        ]
        indexes = [models.Index(fields=["employee", "is_active"])]

    def __str__(self):
        return f"Emergency contact for {self.employee_id}"

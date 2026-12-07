"""
SupplierContact (Phase 09 spec sections 8-9, 37) — a supplier may have
any number of contacts; at most one ACTIVE one may be flagged primary.
2-state `is_active` lifecycle (not a 4-state `status` like Supplier
itself) — same shape Branch/Warehouse use, since a contact only ever
needs "usable" vs. "not usable right now", never a Supplier-style
SUSPENDED state of its own.
"""

from django.db import models


class SupplierContact(models.Model):
    supplier = models.ForeignKey("suppliers.Supplier", on_delete=models.CASCADE, related_name="contacts")

    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100, blank=True)
    job_title = models.CharField(max_length=100, blank=True)
    department = models.CharField(max_length=100, blank=True)

    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    mobile = models.CharField(max_length=30, blank=True)
    notes = models.TextField(blank=True)

    is_primary = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["supplier_id", "-is_primary", "first_name"]
        constraints = [
            # "At most one ACTIVE primary contact" (spec section 9) —
            # condition includes is_active so a now-inactive contact
            # that used to be primary never blocks a new one.
            models.UniqueConstraint(
                fields=["supplier"],
                condition=models.Q(is_primary=True, is_active=True),
                name="unique_active_primary_contact_per_supplier",
            ),
        ]
        indexes = [models.Index(fields=["supplier", "is_active"])]

    def __str__(self):
        full_name = f"{self.first_name} {self.last_name}".strip()
        return f"{full_name} ({self.supplier_id})"

"""
Customer — a tenant-owned business partner on the SELLING side (Phase
11 spec sections 3-4), the natural counterpart to Supplier (Phase 09)
on the buying side. Explicitly NOT a `User` (spec section 3: a walk-in
customer has no login credentials and never will by default) — no FK to
`apps.accounts.User` at all; a future e-commerce phase can add one as a
genuinely optional, separate relationship without touching this model.

ONE generic model for both INDIVIDUAL and BUSINESS customers (spec
section 5) — never two unrelated tables. `customer_number` is ALWAYS
server-generated (spec section 6: "client cannot arbitrarily choose the
number") via `apps.purchasing.services.numbering.next_document_number()`
— reused rather than duplicated, the same document_type-keyed
`DocumentSequence` table Phase 10's PO/GR numbers already use (see
services/customers.py's module docstring for why this cross-app
dependency is fine: Customers, Phase 11, depending on a Phase 10
utility follows this project's existing "later phase depends on an
earlier phase's service" pattern throughout, not a new direction).

Only `status` is a lifecycle field — no parallel `is_active` boolean,
despite the spec's own suggested field list including one (Development
Rule 24, same rejection Product/Supplier already made).
"""

import uuid

from django.core.exceptions import ValidationError
from django.db import models

from apps.tenants.models import TenantOwnedModel

from .choices import CustomerStatus, CustomerType, PreferredContactMethod


class Customer(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    customer_number = models.CharField(max_length=32, editable=False)

    customer_type = models.CharField(max_length=12, choices=CustomerType.choices, default=CustomerType.INDIVIDUAL)

    # Individual name parts — all blank for a BUSINESS customer.
    first_name = models.CharField(max_length=100, blank=True)
    middle_name = models.CharField(max_length=100, blank=True)
    last_name = models.CharField(max_length=100, blank=True)

    # Business identity — blank for an INDIVIDUAL customer.
    company_name = models.CharField(max_length=255, blank=True)

    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    mobile_phone = models.CharField(max_length=30, blank=True)

    date_of_birth = models.DateField(null=True, blank=True)
    tax_number = models.CharField(max_length=100, blank=True)
    registration_number = models.CharField(max_length=100, blank=True)

    customer_group = models.ForeignKey(
        "customers.CustomerGroup", null=True, blank=True, on_delete=models.PROTECT, related_name="customers"
    )
    status = models.CharField(max_length=10, choices=CustomerStatus.choices, default=CustomerStatus.ACTIVE, db_index=True)
    preferred_contact_method = models.CharField(
        max_length=10, choices=PreferredContactMethod.choices, default=PreferredContactMethod.NONE, blank=True
    )

    # Sensitive — RBAC-gated in the serializer (customers.notes.view),
    # never sent to a public/e-commerce-facing endpoint (spec section 18).
    notes = models.TextField(blank=True)

    # Non-critical, flexible extension point (same role as Product's own
    # `metadata` field, Phase 06) — never a home for core structured
    # data (email/phone/status/group), which must always stay real
    # columns (spec section 19).
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["tenant", "customer_number"], name="unique_customer_number_per_tenant"),
        ]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["customer_number"]),
            models.Index(fields=["customer_type"]),
            models.Index(fields=["customer_group"]),
            models.Index(fields=["email"]),
            models.Index(fields=["phone"]),
            models.Index(fields=["mobile_phone"]),
            models.Index(fields=["tax_number"]),
            models.Index(fields=["registration_number"]),
            models.Index(fields=["created_at"]),
        ]

    def clean(self):
        super().clean()
        if self.customer_group_id and self.customer_group.tenant_id != self.tenant_id:
            raise ValidationError({"customer_group": "This customer group does not belong to the current tenant."})
        if self.customer_type == CustomerType.INDIVIDUAL and not (self.first_name or self.last_name):
            raise ValidationError({"first_name": "An individual customer needs at least a first or last name."})
        if self.customer_type == CustomerType.BUSINESS and not self.company_name:
            raise ValidationError({"company_name": "A business customer needs a company name."})

    def __str__(self):
        return f"{self.display_name} ({self.customer_number})"

    @property
    def display_name(self):
        """The one, reusable name-building helper (spec section 36) —
        never duplicated across serializers/views."""
        if self.customer_type == CustomerType.BUSINESS:
            return self.company_name
        return " ".join(part for part in (self.first_name, self.middle_name, self.last_name) if part)

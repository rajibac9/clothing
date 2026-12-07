"""
CustomerAddress (Phase 11 spec sections 12-14). Deliberately a
DIFFERENT primary-address rule than Phase 09's `SupplierAddress`: one
primary ACTIVE address PER `address_type`, not one primary address
globally — spec section 14 explicitly recommends this ("Primary Billing
and Primary Shipping... preferable for future e-commerce compatibility")
far more directly than Phase 09's spec did, and a customer routinely
needs a different billing vs. shipping address at once, unlike a
supplier's single office address. Documented here as a deliberate,
spec-directed departure from the `SupplierAddress` precedent, not an
inconsistency.
"""

from django.db import models

from common.validators import COUNTRY_CODE_VALIDATOR

from .choices import CustomerAddressType


class CustomerAddress(models.Model):
    customer = models.ForeignKey("customers.Customer", on_delete=models.CASCADE, related_name="addresses")

    address_type = models.CharField(max_length=20, choices=CustomerAddressType.choices, default=CustomerAddressType.OTHER)
    label = models.CharField(max_length=100, blank=True)
    recipient_name = models.CharField(max_length=255, blank=True, help_text="Defaults to the customer's own name if left blank.")

    address_line_1 = models.CharField(max_length=255, blank=True)
    address_line_2 = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=100, blank=True)
    state_province = models.CharField(max_length=100, blank=True)
    postal_code = models.CharField(max_length=20, blank=True)
    country = models.CharField(max_length=2, blank=True, validators=[COUNTRY_CODE_VALIDATOR])
    phone = models.CharField(max_length=30, blank=True)

    is_primary = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["customer_id", "address_type", "-is_primary"]
        constraints = [
            models.UniqueConstraint(
                fields=["customer", "address_type"],
                condition=models.Q(is_primary=True, is_active=True),
                name="unique_active_primary_address_per_customer_per_type",
            ),
        ]
        indexes = [
            models.Index(fields=["customer", "is_active"]),
            models.Index(fields=["address_type"]),
            models.Index(fields=["country"]),
            models.Index(fields=["city"]),
        ]

    def __str__(self):
        return f"{self.get_address_type_display()} — {self.customer_id}"

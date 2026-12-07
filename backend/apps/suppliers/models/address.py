"""
SupplierAddress (Phase 09 spec sections 10-11, 38). A supplier may have
several addresses of different `address_type`s (head office, billing,
shipping, warehouse) — billing and shipping are deliberately NOT
assumed to be the same address. Exactly one simple rule for "primary",
not distinguished by type (spec section 11: "Prefer a simple rule: one
primary active supplier address").
"""

from django.db import models

from common.validators import COUNTRY_CODE_VALIDATOR

from .choices import SupplierAddressType


class SupplierAddress(models.Model):
    supplier = models.ForeignKey("suppliers.Supplier", on_delete=models.CASCADE, related_name="addresses")

    address_type = models.CharField(max_length=20, choices=SupplierAddressType.choices, default=SupplierAddressType.OTHER)
    label = models.CharField(max_length=100, blank=True, help_text="Optional free-text label, e.g. 'Main Warehouse'.")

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
        ordering = ["supplier_id", "-is_primary", "address_type"]
        constraints = [
            models.UniqueConstraint(
                fields=["supplier"],
                condition=models.Q(is_primary=True, is_active=True),
                name="unique_active_primary_address_per_supplier",
            ),
        ]
        indexes = [models.Index(fields=["supplier", "is_active"])]

    def __str__(self):
        return f"{self.get_address_type_display()} — {self.supplier_id}"

"""
POSCart / POSCartItem — temporary, pre-checkout operational state
(Phase 13 spec section 13). A server-side representation was chosen
over pure request/session state specifically because HELD carts need
to survive across requests/devices and be safely resumable (spec's own
stated criteria) — the cart is real, tenant-scoped data.

NO SEPARATE `HeldCart` MODEL (a deliberate simplification of the spec's
own suggested section 25 model): holding a cart is a STATUS
TRANSITION on this SAME row (`DRAFT` -> `HELD` -> `DRAFT` again on
resume), not a second table describing the same cart under a different
name — the spec's own suggested `HeldCart` fields (`cart_reference`,
`customer`, `status`, `notes`, `created_by`) are already fully covered
by `POSCart` + its own `status`/`customer`/`notes`/`created_by` fields.
A second table would just be redundant bookkeeping, which section 13's
own "do not create unnecessary duplication" instruction argues against.

`POSCartItem` intentionally does NOT store `line_subtotal`/`line_total`
— those are computed on the fly (`services/carts.py:calculate_cart_totals()`)
rather than duplicated, stored, derived state; the only values that
matter are the ones a `SalesOrderLine` will eventually snapshot for
real (spec section 19: `unit_price` "must be calculated server-side").
"""

import uuid
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models

from apps.tenants.models import TenantOwnedModel

from .choices import POSCartStatus, TenderType


class POSCart(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    session = models.ForeignKey("pos.POSSession", on_delete=models.CASCADE, related_name="carts")
    customer = models.ForeignKey(
        "customers.Customer", null=True, blank=True, on_delete=models.PROTECT, related_name="pos_carts",
        help_text="Null for a walk-in customer (spec section 17) — never forced.",
    )
    sales_order = models.ForeignKey(
        "sales.SalesOrder", null=True, blank=True, on_delete=models.PROTECT, related_name="pos_cart",
        help_text="Set once checkout completes.",
    )

    status = models.CharField(max_length=10, choices=POSCartStatus.choices, default=POSCartStatus.DRAFT, db_index=True)
    tender_type = models.CharField(
        max_length=10, choices=TenderType.choices, default=TenderType.CASH, blank=True,
        help_text="A label only — no amount tracking, no gateway integration (spec section 11).",
    )

    notes = models.TextField(blank=True)

    # Idempotency (spec section 29) — checked BEFORE anything else in
    # checkout_pos_cart(), so a client retrying after a timeout gets the
    # original completed result back instead of a confusing "already
    # checked out" error.
    idempotency_key = models.CharField(max_length=100, blank=True)

    held_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["tenant", "idempotency_key"],
                condition=models.Q(idempotency_key__gt=""),
                name="unique_pos_cart_idempotency_key_per_tenant",
            ),
        ]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["session", "status"]),
            models.Index(fields=["created_at"]),
        ]

    def __str__(self):
        return f"Cart {self.public_id} ({self.status}) — session {self.session_id}"

    @property
    def is_editable(self):
        return self.status == POSCartStatus.DRAFT


class POSCartItem(models.Model):
    cart = models.ForeignKey(POSCart, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey("products.Product", on_delete=models.PROTECT, related_name="pos_cart_items")
    variant = models.ForeignKey(
        "products.ProductVariant", null=True, blank=True, on_delete=models.PROTECT, related_name="pos_cart_items"
    )

    quantity = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(Decimal("0.0001"))])

    # NULL means "use the effective selling price" (Phase 07) — same
    # nullable-means-inherit meaning ProductVariant's own price fields
    # use, never a copied/duplicated value (spec section 19).
    unit_price_override = models.DecimalField(max_digits=14, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(0)])
    price_override_reason = models.CharField(max_length=255, blank=True)
    price_overridden_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    discount_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    notes = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["cart_id", "id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name="pos_cart_item_quantity_positive"),
        ]
        indexes = [models.Index(fields=["cart"]), models.Index(fields=["product"]), models.Index(fields=["variant"])]

    def clean(self):
        super().clean()
        if self.variant_id and self.product_id and self.variant.product_id != self.product_id:
            raise ValidationError({"variant": "This variant does not belong to the given product."})

    def __str__(self):
        target = self.variant or self.product
        return f"{target} x{self.quantity} (cart {self.cart_id})"

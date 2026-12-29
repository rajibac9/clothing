"""
What the public website adds to the ERP: emailed checkout codes, the web side
of a sales order, and the queue of "this page changed" messages to the site.

An `OnlineOrder` never duplicates its `SalesOrder`: lines, totals, stock and
status live there. It holds only what a sales order has no place for.
"""

import uuid

from django.db import models

from apps.tenants.models import TenantOwnedModel


class EmailCode(models.Model):
    """One emailed checkout code. Only a keyed hash is kept."""

    store = models.ForeignKey("settings.Store", on_delete=models.CASCADE, related_name="email_codes")
    email = models.EmailField()
    code_hash = models.CharField(max_length=64)
    requester_hash = models.CharField(max_length=64, blank=True, help_text="Keyed hash of the shopper's address, for rate limits.")
    attempts = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [
            models.Index(fields=["store", "email", "created_at"]),
            models.Index(fields=["store", "requester_hash", "created_at"]),
        ]

    def __str__(self):
        return f"Checkout code #{self.pk} for store {self.store_id}"


class OnlinePaymentMethod(models.TextChoices):
    COD = "cod", "Cash on delivery"
    ADVANCE = "advance", "Pay before delivery"  # the shop says how when it calls
    FONEPAY = "fonepay", "Paid by QR"
    ESEWA = "esewa", "eSewa"


class OnlineOrder(TenantOwnedModel):
    public_id = models.UUIDField(
        default=uuid.uuid4, editable=False, unique=True, help_text="Unguessable: it is the shopper's tracking link."
    )
    store = models.ForeignKey("settings.Store", null=True, on_delete=models.SET_NULL, related_name="online_orders")
    sales_order = models.OneToOneField("sales.SalesOrder", on_delete=models.CASCADE, related_name="online_order")

    idempotency_key = models.UUIDField(help_text="Made by the browser. Sending an order twice gives one order.")
    request_hash = models.CharField(max_length=64)

    payment_method = models.CharField(max_length=10, choices=OnlinePaymentMethod.choices, default=OnlinePaymentMethod.COD)
    email = models.EmailField(help_text="Proven with an emailed code.")
    phone = models.CharField(max_length=16, help_text="As typed, not proven: staff call it before accepting.")
    zone_code = models.CharField(max_length=40)
    zone_label = models.CharField(max_length=120)
    zone_eta = models.CharField(max_length=120, blank=True)
    vat_included = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True, help_text="VAT inside the goods' price; empty for a shop without VAT.")

    pay_now = models.DecimalField(max_digits=14, decimal_places=2, default=0, help_text="To be paid by QR before the order counts: everything, or the delivery fee.")
    paid_now_at = models.DateTimeField(null=True, blank=True)

    hold_expires_at = models.DateTimeField(help_text="Stock goes back on sale then, unless staff accepted the order.")
    accepted_at = models.DateTimeField(null=True, blank=True)
    accepted_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    expired_at = models.DateTimeField(null=True, blank=True)

    class Meta(TenantOwnedModel.Meta):
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["store", "idempotency_key"], name="unique_online_order_key_per_store"),
        ]
        indexes = [
            models.Index(fields=["tenant", "created_at"]),
            models.Index(
                fields=["hold_expires_at"],
                condition=models.Q(accepted_at__isnull=True, expired_at__isnull=True),
                name="online_order_open_holds",
            ),
        ]

    def __str__(self):
        return f"Online order {self.sales_order.order_number}"

    @property
    def amount_kept(self):
        """What the shopper has paid and not had back."""
        payment = getattr(self.sales_order, "payment", None)
        return payment.amount_paid - payment.amount_refunded if payment else 0

    @property
    def paid(self):
        return self.amount_kept >= self.sales_order.total_amount

    @property
    def left_to_pay_now(self):
        return max(self.pay_now - self.amount_kept, 0)

    @property
    def to_return(self):
        """Money in an order that came to nothing: the shop sends it back."""
        return self.amount_kept if self.stage in ("cancelled", "expired") else 0

    @property
    def parcel(self):
        """The parcel it was last sent in, unless that one came to nothing."""
        gone = ("cancelled", "failed")
        return next((s for s in self.sales_order.shipments.all() if s.state not in gone), None)

    @property
    def stage(self):
        """Where the order is, in the shopper's terms."""
        from apps.sales.models import SalesOrderStatus as S

        status = self.sales_order.status
        if self.expired_at:
            return "expired"
        if status == S.CANCELLED:
            return "cancelled"
        if status in (S.FULFILLED, S.CLOSED):
            return "sent"
        if status == S.PARTIALLY_FULFILLED or self.accepted_at:
            return "accepted"
        return "received" if self.paid_now_at or not self.left_to_pay_now else "unpaid"


class QrState(models.TextChoices):
    WAITING = "waiting", "Waiting"
    PAID = "paid", "Paid"
    CLOSED = "closed", "Never paid"


class QrPayment(TenantOwnedModel):
    """One QR code shown to a shopper. A code that ran out is kept: it may still be paid."""

    online = models.ForeignKey(OnlineOrder, on_delete=models.CASCADE, related_name="qr_payments")
    prn = models.CharField(max_length=25, unique=True, help_text="Our number for it at Fonepay.")
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    text = models.CharField(max_length=1000, help_text="What the code says.")
    state = models.CharField(max_length=10, choices=QrState.choices, default=QrState.WAITING)
    expires_at = models.DateTimeField()
    next_check_at = models.DateTimeField(null=True, blank=True)
    trace = models.CharField(max_length=60, blank=True, help_text="Fonepay's number for the payment.")
    paid_twice = models.DecimalField(max_digits=14, decimal_places=2, default=0, help_text="More than the order cost: it goes back to the shopper.")

    class Meta(TenantOwnedModel.Meta):
        indexes = [models.Index(fields=["next_check_at"], condition=models.Q(state="waiting"), name="qr_codes_to_check")]

    def __str__(self):
        return f"{self.prn} ({self.state})"


class SiteRefresh(models.Model):
    """A message waiting to tell the website which pages changed. Written in
    the same transaction as the change; sent by `storefront_worker`, then deleted."""

    store = models.ForeignKey("settings.Store", on_delete=models.CASCADE, related_name="refreshes")
    tags = models.JSONField()
    attempts = models.PositiveSmallIntegerField(default=0)
    next_attempt_at = models.DateTimeField()
    last_error = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]
        indexes = [models.Index(fields=["next_attempt_at"])]

"""
Parcels handed to a courier. A `Shipment` belongs to a sales order, so an
order from the website, WhatsApp or the counter is sent the same way.

A shop's money never lives here except as facts about the parcel: the cash the
rider was asked to collect, what the courier charges, and which of the courier's
statements settled it. The payment itself is recorded on the sales order.
"""

import uuid

from django.db import models
from django.db.models.functions import Lower

from apps.tenants.models import TenantOwnedModel


class Courier(models.TextChoices):
    PICKNDROP = "pickndrop", "Pick & Drop"
    NCM = "ncm", "Nepal Can Move"


class ShipmentState(models.TextChoices):
    BOOKING = "booking", "Booking"  # the courier is being asked right now
    UNSURE = "unsure", "Not sure"  # no clear answer: it may or may not exist there
    BOOKED = "booked", "Booked"
    MOVING = "moving", "On the way"
    DELIVERED = "delivered", "Delivered"
    RETURNED = "returned", "Returned"
    CANCELLED = "cancelled", "Cancelled"
    FAILED = "failed", "Refused"  # the courier said no, so nothing exists there

    @classmethod
    def active(cls):
        """An order has at most one of these: it is never sent twice."""
        return [cls.BOOKING, cls.UNSURE, cls.BOOKED, cls.MOVING, cls.DELIVERED]


class ShopCourier(TenantOwnedModel):
    """A courier a shop may use. The account is the platform's own, and the cash
    riders collect is paid into it, so only a platform admin switches this on."""

    courier = models.CharField(max_length=20, choices=Courier.choices)
    is_active = models.BooleanField(default=False)
    pickup_address = models.CharField(max_length=200, blank=True, help_text="Where the rider collects parcels.")
    source_branch = models.CharField(max_length=80, blank=True, help_text="Nepal Can Move only: the branch parcels start from.")
    pickup_asked_at = models.DateTimeField(null=True, blank=True)

    class Meta(TenantOwnedModel.Meta):
        constraints = [models.UniqueConstraint(fields=["tenant", "courier"], name="unique_courier_per_shop")]

    def __str__(self):
        return f"{self.get_courier_display()} for shop {self.tenant_id}"


class CourierBranch(models.Model):
    """The courier's own list of places it delivers to, refreshed every day."""

    courier = models.CharField(max_length=20, choices=Courier.choices)
    name = models.CharField(max_length=120, help_text="Exactly as the courier spells it: bookings are made with it.")
    district = models.CharField(max_length=60, blank=True)
    municipality = models.CharField(max_length=120, blank=True)
    areas = models.JSONField(default=list)
    fee = models.DecimalField(
        max_digits=8, decimal_places=2, null=True, blank=True, help_text="What delivery there costs. Couriers don't tell us: a platform admin keeps it."
    )
    is_active = models.BooleanField(default=True)
    synced_at = models.DateTimeField()

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(fields=["courier", "name"], name="unique_courier_branch")]

    def __str__(self):
        return f"{self.name} ({self.courier})"


class Shipment(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    sales_order = models.ForeignKey("sales.SalesOrder", on_delete=models.PROTECT, related_name="shipments")
    courier = models.CharField(max_length=20, choices=Courier.choices)
    state = models.CharField(max_length=12, choices=ShipmentState.choices, default=ShipmentState.BOOKING, db_index=True)

    reference = models.CharField(max_length=60, unique=True, help_text="Our number, on the courier's side.")
    branch = models.CharField(max_length=120)
    recipient = models.JSONField(help_text="name, phone, area, landmark and the pin on the map, as sent to the courier.")
    contents = models.CharField(max_length=255)
    weight_kg = models.DecimalField(max_digits=6, decimal_places=2, default=1)
    express = models.BooleanField(default=False)
    instruction = models.CharField(max_length=255, blank=True)
    cod_amount = models.DecimalField(max_digits=14, decimal_places=2, help_text="Cash the rider collects.")

    courier_order_id = models.CharField(max_length=60, blank=True)
    tracking_url = models.URLField(max_length=500, blank=True)
    charge = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True, help_text="What the courier bills for it.")
    courier_status = models.CharField(max_length=80, blank=True, help_text="In the courier's own words.")
    problem = models.CharField(max_length=300, blank=True)

    cod_settled = models.DecimalField(max_digits=14, decimal_places=2, default=0, help_text="How much of the rider's cash is accounted for.")
    fee_settled = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True, help_text="What they billed on their statements; empty until one names it.")

    booked_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    handed_over_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    next_check_at = models.DateTimeField(null=True, blank=True)

    class Meta(TenantOwnedModel.Meta):
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["sales_order"], condition=models.Q(state__in=["booking", "unsure", "booked", "moving", "delivered"]), name="one_parcel_per_order"
            ),
            models.UniqueConstraint(fields=["courier", "courier_order_id"], condition=~models.Q(courier_order_id=""), name="unique_parcel_at_courier"),
        ]
        indexes = [models.Index(fields=["next_check_at"], condition=models.Q(state__in=["booked", "moving"]), name="parcels_to_check")]

    def __str__(self):
        return f"{self.reference} ({self.state})"


class CourierStatement(models.Model):
    """One payment from a courier: the cash of many parcels, less their fees. The
    account is the platform's, so one statement can hold parcels of many shops."""

    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    courier = models.CharField(max_length=20, choices=Courier.choices)
    reference = models.CharField(max_length=80, help_text="Their statement or bank transfer number. The same one can't be entered twice.")
    paid_on = models.DateField()
    note = models.CharField(max_length=300, blank=True)
    received = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    fees = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    created_by = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint("courier", Lower("reference"), name="unique_courier_statement")]

    def __str__(self):
        return f"{self.get_courier_display()} {self.reference}"


class ShopPayout(TenantOwnedModel):
    """The platform passed a shop's courier cash on to it."""

    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    paid_on = models.DateField()
    reference = models.CharField(max_length=80, help_text="The bank transfer's number.")
    created_by = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL, related_name="+")

    class Meta(TenantOwnedModel.Meta):
        ordering = ["-created_at"]


class Shortfall(models.TextChoices):
    OWED = "owed", "They still owe it"
    LOST = "lost", "Lost: the shop bears it"
    DIRECT = "direct", "The shopper paid the shop"


class StatementLine(TenantOwnedModel):
    statement = models.ForeignKey(CourierStatement, on_delete=models.PROTECT, related_name="lines")
    shipment = models.ForeignKey(Shipment, on_delete=models.PROTECT, related_name="statement_lines")
    received = models.DecimalField(max_digits=14, decimal_places=2)
    fee = models.DecimalField(max_digits=14, decimal_places=2)
    short = models.DecimalField(max_digits=14, decimal_places=2, default=0, help_text="How much less than expected.")
    shortfall = models.CharField(max_length=10, choices=Shortfall.choices, blank=True)
    paid_twice = models.DecimalField(max_digits=14, decimal_places=2, default=0, help_text="More than the order still owed: it goes back to the shopper.")
    payout = models.ForeignKey(ShopPayout, null=True, blank=True, on_delete=models.PROTECT, related_name="lines")

    class Meta(TenantOwnedModel.Meta):
        ordering = ["pk"]
        constraints = [models.UniqueConstraint(fields=["statement", "shipment"], name="one_line_per_parcel_and_statement")]

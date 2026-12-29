from decimal import Decimal

from rest_framework import serializers

from .couriers import courier_for
from .models import Courier, CourierBranch, Shipment, ShopCourier
from .services.couriers import addresses
from .services.parcels import mobile


class ShipmentSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    courier_name = serializers.CharField(source="get_courier_display", read_only=True)
    cancels = serializers.SerializerMethodField(help_text="We can cancel it with them from here.")
    finds = serializers.SerializerMethodField(help_text="We can look for it there by our reference.")

    class Meta:
        model = Shipment
        fields = [
            "id", "courier", "courier_name", "state", "reference", "branch", "recipient", "contents", "weight_kg", "express", "instruction",
            "cod_amount", "courier_order_id", "tracking_url", "charge", "courier_status", "problem", "handed_over_at", "delivered_at", "created_at",
            "cancels", "finds",
        ]  # fmt: skip
        read_only_fields = fields

    def get_cancels(self, row):
        return courier_for(row.courier).cancels

    def get_finds(self, row):
        return courier_for(row.courier).finds


class SendSerializer(serializers.Serializer):
    sales_order = serializers.UUIDField()
    courier = serializers.ChoiceField(choices=Courier.choices)
    branch = serializers.CharField(max_length=120)
    name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=30)
    area = serializers.CharField(max_length=160)
    landmark = serializers.CharField(max_length=200)
    weight_kg = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=Decimal("0.1"), max_value=Decimal("50"), default=Decimal("1"))
    express = serializers.BooleanField(default=False)
    instruction = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")

    def validate_phone(self, value):
        number = mobile(value)
        if not number:
            raise serializers.ValidationError("Enter a Nepali mobile number, like 9812345678.")
        return number


class SettleSerializer(serializers.Serializer):
    courier_order_id = serializers.RegexField(r"^[\w./-]{1,60}$", required=False, allow_blank=True, default="")


class ShopCourierSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="get_courier_display", read_only=True)
    configured = serializers.SerializerMethodField(help_text="The platform has an account with them.")
    needs_source_branch = serializers.SerializerMethodField()
    lists_addresses = serializers.SerializerMethodField(help_text="The pickup address is one of theirs, chosen by the platform admin.")

    class Meta:
        model = ShopCourier
        fields = ["courier", "name", "configured", "is_active", "pickup_address", "source_branch", "needs_source_branch", "lists_addresses", "pickup_asked_at"]
        read_only_fields = ["courier", "pickup_asked_at"]

    def get_configured(self, row):
        return courier_for(row.courier).configured()

    def get_needs_source_branch(self, row):
        return courier_for(row.courier).needs_source_branch

    def get_lists_addresses(self, row):
        return courier_for(row.courier).lists_addresses

    def validate_pickup_address(self, value):
        """One of the courier's own, letter for letter. Their list holds the addresses of every shop on the account."""
        if not value or value == self.instance.pickup_address or not courier_for(self.instance.courier).lists_addresses:
            return value
        if not self.context["request"].user.is_superuser:
            raise serializers.ValidationError("Only the platform admin can choose where they collect.")
        if value not in addresses(self.instance.courier):
            raise serializers.ValidationError("They have no such pickup address. Pick one from the list.")
        return value

    def validate_source_branch(self, value):
        """Kept in the courier's own spelling: bookings are made with it."""
        if not value:
            return ""
        branch = CourierBranch.objects.filter(courier=self.instance.courier, name__iexact=value, is_active=True).first()
        if branch is None:
            raise serializers.ValidationError("The courier has no such branch. Pick one from the list.")
        return branch.name

    def validate_is_active(self, value):
        if value != self.instance.is_active and not self.context["request"].user.is_superuser:
            raise serializers.ValidationError("Only the platform admin can switch a courier on or off: riders pay the cash into the platform's account.")
        return value

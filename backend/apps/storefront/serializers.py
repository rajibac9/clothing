"""What the website may send, checked before anything runs."""

import re
from decimal import Decimal

from rest_framework import serializers

from apps.shipping.services import places

from .models import OnlineOrder, OnlinePaymentMethod

MOBILE = re.compile(r"(?:00977|\+?977)?(9[678]\d{8})")


class PhoneField(serializers.CharField):
    """A Nepali mobile number however it was written; gives back its ten digits."""

    def __init__(self, **kwargs):
        super().__init__(**{"max_length": 30, **kwargs})

    def to_internal_value(self, value):
        match = MOBILE.fullmatch(re.sub(r"[\s().-]", "", super().to_internal_value(value)))
        if not match:
            raise serializers.ValidationError("Enter a Nepali mobile number, like 9812345678.")
        return match.group(1)


class LineSerializer(serializers.Serializer):
    variant_id = serializers.UUIDField()
    quantity = serializers.IntegerField(min_value=1, max_value=10)


class QuoteSerializer(serializers.Serializer):
    lines = LineSerializer(many=True, allow_empty=False, max_length=20)
    branch = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")


class SendCodeSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)


class VerifyCodeSerializer(SendCodeSerializer):
    code = serializers.RegexField(r"^\s*[0-9]{6}\s*$")

    def validate_code(self, value):
        return value.strip()


class AddressSerializer(serializers.Serializer):
    """The district and province follow from the branch, so they can't disagree with it."""

    branch = serializers.CharField(max_length=120)
    area = serializers.CharField(max_length=120)
    municipality = serializers.CharField(max_length=100)
    ward = serializers.IntegerField(min_value=1, max_value=33, required=False, allow_null=True, default=None)
    tole = serializers.CharField(max_length=120)
    landmark = serializers.CharField(max_length=160)
    latitude = serializers.DecimalField(max_digits=9, decimal_places=6, required=False, allow_null=True, default=None)
    longitude = serializers.DecimalField(max_digits=9, decimal_places=6, required=False, allow_null=True, default=None)

    def validate(self, address):
        found = places.find_branch(address["branch"])
        area = places.area_label(found[0], address["area"]) if found else None
        if area is None:
            raise serializers.ValidationError({"area": "Choose your area from the list."})
        lat, lng = address["latitude"], address["longitude"]
        if (lat is None) != (lng is None) or (lat is not None and not (26 <= lat <= 31 and 80 <= lng <= 89)):
            raise serializers.ValidationError({"pin": "The pin is not in Nepal. Move it, or take it away."})
        return {**address, "area": area, "district": found[1], "province": found[2]}


class PlaceOrderSerializer(serializers.Serializer):
    idempotency_key = serializers.UUIDField()
    email_proof = serializers.CharField(max_length=1000)
    name = serializers.CharField(max_length=150)
    phone = PhoneField()
    address = AddressSerializer()
    lines = LineSerializer(many=True, allow_empty=False, max_length=20)
    payment_method = serializers.ChoiceField(choices=OnlinePaymentMethod.choices)
    expected_total = serializers.DecimalField(max_digits=14, decimal_places=2)
    expected_pay_now = serializers.DecimalField(max_digits=14, decimal_places=2, required=False, default=Decimal(0))
    note = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")

    def validate_name(self, value):
        return " ".join(value.split())


class OnlineOrderSerializer(serializers.ModelSerializer):
    """For staff: enough to call the shopper and decide."""

    id = serializers.UUIDField(source="public_id", read_only=True)
    sales_order_id = serializers.UUIDField(source="sales_order.public_id", read_only=True)
    order_number = serializers.CharField(source="sales_order.order_number", read_only=True)
    sales_order_status = serializers.CharField(source="sales_order.status", read_only=True)
    customer_name = serializers.CharField(source="sales_order.customer_name_snapshot", read_only=True)
    shipping_address = serializers.JSONField(source="sales_order.shipping_address_snapshot", read_only=True)
    note = serializers.CharField(source="sales_order.notes", read_only=True)
    subtotal = serializers.DecimalField(source="sales_order.subtotal", max_digits=14, decimal_places=2, read_only=True)
    shipping_amount = serializers.DecimalField(source="sales_order.shipping_amount", max_digits=14, decimal_places=2, read_only=True)
    total_amount = serializers.DecimalField(source="sales_order.total_amount", max_digits=14, decimal_places=2, read_only=True)
    store = serializers.CharField(source="store.domain", default=None, read_only=True)
    paid_so_far = serializers.DecimalField(source="amount_kept", max_digits=14, decimal_places=2, read_only=True)
    to_return = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    lines = serializers.SerializerMethodField()
    parcel = serializers.SerializerMethodField()

    class Meta:
        model = OnlineOrder
        fields = [
            "id", "order_number", "sales_order_id", "sales_order_status", "stage", "store", "customer_name", "email", "phone",
            "shipping_address", "zone_code", "zone_label", "payment_method", "note", "lines", "subtotal", "shipping_amount",
            "total_amount", "vat_included", "hold_expires_at", "accepted_at", "expired_at", "created_at", "parcel", "paid",
            "pay_now", "paid_now_at", "paid_so_far", "to_return",
        ]  # fmt: skip

    def get_parcel(self, obj):
        parcel = obj.parcel
        return parcel and {"state": parcel.state, "courier_name": parcel.get_courier_display(), "courier_status": parcel.courier_status}

    def get_lines(self, obj):
        return [
            {"name": line.product_name_snapshot, "sku": line.sku_snapshot, "quantity": int(line.quantity), "total": str(line.line_total)}
            for line in obj.sales_order.lines.all()
        ]

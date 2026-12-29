from decimal import Decimal

from django.utils import timezone
from rest_framework import serializers

from apps.tenants.models import Tenant

from .models import Courier, CourierStatement, Shipment, Shortfall, ShopPayout, StatementLine
from .services import cash

MONEY = {"max_digits": 12, "decimal_places": 2, "min_value": Decimal(0)}


def _not_ahead(day):
    if day > timezone.localdate():
        raise serializers.ValidationError("This day is still to come.")
    return day


class CashParcelSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id")
    shop_name = serializers.CharField(source="tenant.name")
    order_number = serializers.CharField(source="sales_order.order_number")
    sales_order_id = serializers.UUIDField(source="sales_order.public_id")
    recipient_name = serializers.SerializerMethodField()
    courier_name = serializers.CharField(source="get_courier_display")
    cash_due = serializers.SerializerMethodField()
    fee_expected = serializers.SerializerMethodField(help_text="Their price when it was booked; 0 once a statement has billed it.")

    class Meta:
        model = Shipment
        fields = [
            "id", "shop_name", "order_number", "sales_order_id", "recipient_name", "courier_name", "courier_order_id", "reference", "state",
            "delivered_at", "cash_due", "fee_expected",
        ]  # fmt: skip

    def get_recipient_name(self, row):
        return (row.recipient or {}).get("name", "")

    def get_cash_due(self, row):
        return str(cash.cash_left(row))

    def get_fee_expected(self, row):
        return "0.00" if row.fee_settled is not None else str(row.charge or cash.ZERO)


class LineSerializer(serializers.ModelSerializer):
    shop_name = serializers.CharField(source="tenant.name")
    order_number = serializers.CharField(source="shipment.sales_order.order_number")
    sales_order_id = serializers.UUIDField(source="shipment.sales_order.public_id")
    courier_order_id = serializers.CharField(source="shipment.courier_order_id")
    statement = serializers.CharField(source="statement.__str__")
    paid_on = serializers.DateField(source="statement.paid_on")
    shortfall_words = serializers.CharField(source="get_shortfall_display")
    payout_reference = serializers.CharField(source="payout.reference", default=None)

    class Meta:
        model = StatementLine
        fields = [
            "id", "shop_name", "order_number", "sales_order_id", "courier_order_id", "statement", "paid_on", "received", "fee", "short", "shortfall",
            "shortfall_words", "paid_twice", "payout_reference",
        ]  # fmt: skip


class StatementSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id")
    courier_name = serializers.CharField(source="get_courier_display")

    class Meta:
        model = CourierStatement
        fields = ["id", "courier", "courier_name", "reference", "paid_on", "note", "received", "fees", "created_at"]


class StatementDetailSerializer(StatementSerializer):
    lines = serializers.SerializerMethodField()

    class Meta(StatementSerializer.Meta):
        fields = [*StatementSerializer.Meta.fields, "lines"]

    def get_lines(self, row):
        return LineSerializer(row.lines.select_related("shipment__sales_order", "statement", "payout", "tenant"), many=True).data


class NewLineSerializer(serializers.Serializer):
    shipment = serializers.UUIDField()
    received = serializers.DecimalField(**MONEY)
    fee = serializers.DecimalField(**MONEY)
    shortfall = serializers.ChoiceField(choices=Shortfall.choices, required=False, allow_blank=True, default="")


class NewStatementSerializer(serializers.Serializer):
    courier = serializers.ChoiceField(choices=Courier.choices)
    reference = serializers.CharField(max_length=80)
    paid_on = serializers.DateField(validators=[_not_ahead])
    note = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    lines = NewLineSerializer(many=True, allow_empty=False, max_length=1000)

    def validate_lines(self, lines):
        if len({line["shipment"] for line in lines}) != len(lines):
            raise serializers.ValidationError("A parcel is in the list twice.")
        return lines


class ParcelFilterSerializer(serializers.Serializer):
    courier = serializers.ChoiceField(choices=Courier.choices)
    on_the_way = serializers.BooleanField(default=False)


class PayoutSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id")
    shop_name = serializers.CharField(source="tenant.name")

    class Meta:
        model = ShopPayout
        fields = ["id", "shop_name", "amount", "paid_on", "reference", "created_at"]


class PayShopSerializer(serializers.Serializer):
    shop = serializers.SlugRelatedField(source="tenant", slug_field="public_id", queryset=Tenant.objects.all())
    amount = serializers.DecimalField(**MONEY)
    paid_on = serializers.DateField(validators=[_not_ahead])
    reference = serializers.CharField(max_length=80)

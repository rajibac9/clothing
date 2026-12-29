from decimal import Decimal

from rest_framework import serializers

from ..models import POSCart, POSCartItem
from ..models.choices import TenderType


class POSCartItemSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)
    product_id = serializers.UUIDField(source="product.public_id", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    # Two sizes of one shirt are two lines: the cashier has to see which is which.
    display_name = serializers.SerializerMethodField()
    variant_id = serializers.SerializerMethodField()
    is_price_overridden = serializers.SerializerMethodField()
    effective_unit_price = serializers.SerializerMethodField()

    class Meta:
        model = POSCartItem
        fields = [
            "id",
            "product_id",
            "product_name",
            "display_name",
            "variant_id",
            "quantity",
            "unit_price_override",
            "effective_unit_price",
            "is_price_overridden",
            "price_override_reason",
            "discount_amount",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_display_name(self, obj):
        return obj.variant.display_name if obj.variant_id else obj.product.name

    def get_variant_id(self, obj):
        return str(obj.variant.public_id) if obj.variant_id else None

    def get_is_price_overridden(self, obj):
        return obj.unit_price_override is not None

    def get_effective_unit_price(self, obj):
        from ..services import effective_unit_price

        return effective_unit_price(obj)


class POSCartItemInputSerializer(serializers.Serializer):
    product_id = serializers.UUIDField(required=False)
    variant_id = serializers.UUIDField(required=False)
    quantity = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0.0001"))
    unit_price_override = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True, min_value=Decimal("0"))
    price_override_reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    discount_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if not attrs.get("product_id") and not attrs.get("variant_id"):
            raise serializers.ValidationError({"product_id": "Either product_id or variant_id is required."})
        return attrs


class POSCartItemUpdateSerializer(serializers.Serializer):
    quantity = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0.0001"), required=False)
    unit_price_override = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True, min_value=Decimal("0"))
    price_override_reason = serializers.CharField(max_length=255, required=False, allow_blank=True)
    discount_amount = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    notes = serializers.CharField(required=False, allow_blank=True)


class POSCartSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    session_id = serializers.UUIDField(source="session.public_id", read_only=True)
    customer_id = serializers.SerializerMethodField()
    customer_name = serializers.CharField(source="customer.display_name", read_only=True, default=None)
    sales_order_id = serializers.SerializerMethodField()
    order_number = serializers.CharField(source="sales_order.order_number", read_only=True, default=None)
    items = POSCartItemSerializer(many=True, read_only=True)
    totals = serializers.SerializerMethodField()
    is_editable = serializers.BooleanField(read_only=True)

    class Meta:
        model = POSCart
        fields = [
            "id",
            "session_id",
            "customer_id",
            "customer_name",
            "status",
            "is_editable",
            "tender_type",
            "notes",
            "items",
            "totals",
            "sales_order_id",
            "order_number",
            "held_at",
            "cancelled_at",
            "completed_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_customer_id(self, obj):
        return str(obj.customer.public_id) if obj.customer_id else None

    def get_sales_order_id(self, obj):
        return str(obj.sales_order.public_id) if obj.sales_order_id else None

    def get_totals(self, obj):
        from ..services import calculate_cart_totals

        totals = calculate_cart_totals(cart=obj)
        return {"subtotal": totals["subtotal"], "total": totals["total"]}


class POSCartCreateSerializer(serializers.Serializer):
    session_id = serializers.UUIDField()
    customer_id = serializers.UUIDField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    idempotency_key = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")


class POSCartUpdateSerializer(serializers.Serializer):
    customer_id = serializers.UUIDField(required=False, allow_null=True)
    tender_type = serializers.ChoiceField(choices=TenderType.choices, required=False)
    notes = serializers.CharField(required=False, allow_blank=True)


class POSCheckoutSerializer(serializers.Serializer):
    tender_type = serializers.ChoiceField(choices=TenderType.choices, required=False)
    coupon_code = serializers.CharField(max_length=64, required=False, allow_blank=True, allow_null=True)

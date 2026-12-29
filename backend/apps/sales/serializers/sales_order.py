"""
`SalesOrderSerializer`/`SalesOrderLineSerializer.to_representation()`
strip every monetary field unless the caller holds
`sales.order_cost.view` — mirroring `purchasing.purchase_order_cost.view`
exactly (spec section 46: "Sales users should not automatically receive
supplier cost... do not expose inventory cost through sales APIs" —
`list_price`/`unit_price` are SELLING prices, never cost, but the
header totals and per-line discount/tax figures are still commercially
sensitive the same way a PO's are).
"""

from decimal import Decimal

from rest_framework import serializers

from apps.products.piece_fields import PieceFieldsMixin
from apps.roles.engine import has_permission

from ..models import OrderSource, SalesOrder, SalesOrderLine

LINE_COST_FIELDS = ("list_price", "unit_price", "discount_amount", "tax_amount", "line_subtotal", "line_total")
SO_COST_FIELDS = ("currency", "subtotal", "discount_amount", "tax_amount", "shipping_amount", "other_charges", "total_amount", "applied_coupon_code")


class SalesOrderLineSerializer(PieceFieldsMixin, serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)
    product_id = serializers.UUIDField(source="product.public_id", read_only=True)
    product_name = serializers.CharField(source="product_name_snapshot", read_only=True)
    variant_id = serializers.SerializerMethodField()
    remaining_quantity = serializers.DecimalField(max_digits=14, decimal_places=4, read_only=True)
    is_fully_fulfilled = serializers.BooleanField(read_only=True)
    is_price_overridden = serializers.BooleanField(read_only=True)

    class Meta:
        model = SalesOrderLine
        fields = [
            "id",
            "product_id",
            "product_name",
            "variant_id",
            "options",
            "image_url",
            "sku_snapshot",
            "barcode_snapshot",
            "quantity",
            "fulfilled_quantity",
            "remaining_quantity",
            "is_fully_fulfilled",
            "list_price",
            "unit_price",
            "is_price_overridden",
            "price_override_reason",
            "discount_amount",
            "tax_amount",
            "line_subtotal",
            "line_total",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_variant_id(self, obj):
        return str(obj.variant.public_id) if obj.variant_id else None

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        if not has_permission(getattr(request, "user", None), getattr(request, "tenant", None), "sales.order_cost.view"):
            for field in LINE_COST_FIELDS:
                data.pop(field, None)
        return data


class SalesOrderSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    customer_id = serializers.SerializerMethodField()
    warehouse_id = serializers.UUIDField(source="warehouse.public_id", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    branch_id = serializers.SerializerMethodField()
    branch_name = serializers.CharField(source="branch.name", read_only=True, default=None)
    created_by_email = serializers.SerializerMethodField()
    lines = SalesOrderLineSerializer(many=True, read_only=True)
    is_editable = serializers.BooleanField(read_only=True)
    source_label = serializers.CharField(source="get_source_display", read_only=True)

    class Meta:
        model = SalesOrder
        fields = [
            "id",
            "order_number",
            "customer_id",
            "customer_name_snapshot",
            "customer_email_snapshot",
            "customer_phone_snapshot",
            "billing_address_snapshot",
            "shipping_address_snapshot",
            "warehouse_id",
            "warehouse_name",
            "branch_id",
            "branch_name",
            "status",
            "is_editable",
            "source",
            "source_label",
            "order_date",
            "currency",
            "subtotal",
            "discount_amount",
            "tax_amount",
            "shipping_amount",
            "other_charges",
            "total_amount",
            "applied_coupon_code",
            "customer_reference",
            "notes",
            "internal_notes",
            "created_by_email",
            "lines",
            "confirmed_at",
            "cancelled_at",
            "fulfilled_at",
            "closed_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_customer_id(self, obj):
        return str(obj.customer.public_id) if obj.customer_id else None

    def get_branch_id(self, obj):
        return str(obj.branch.public_id) if obj.branch_id else None

    def get_created_by_email(self, obj):
        return obj.created_by.email if obj.created_by_id else None

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        user = getattr(request, "user", None)
        tenant = getattr(request, "tenant", None)
        if not has_permission(user, tenant, "sales.order_cost.view"):
            for field in SO_COST_FIELDS:
                data.pop(field, None)
            data.pop("internal_notes", None)
        return data


class SalesOrderLineInputSerializer(serializers.Serializer):
    product_id = serializers.UUIDField(required=False)
    variant_id = serializers.UUIDField(required=False)
    quantity = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0.0001"))
    unit_price = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True, min_value=Decimal("0"))
    price_override_reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    discount_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))
    tax_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if not attrs.get("product_id") and not attrs.get("variant_id"):
            raise serializers.ValidationError({"product_id": "Either product_id or variant_id is required."})
        return attrs


class SalesOrderLineUpdateSerializer(serializers.Serializer):
    quantity = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0.0001"), required=False)
    unit_price = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    price_override_reason = serializers.CharField(max_length=255, required=False, allow_blank=True)
    discount_amount = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    tax_amount = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    notes = serializers.CharField(required=False, allow_blank=True)


class SalesOrderCreateSerializer(serializers.Serializer):
    customer_id = serializers.UUIDField(required=False, allow_null=True)
    warehouse_id = serializers.UUIDField()
    branch_id = serializers.UUIDField(required=False, allow_null=True)
    order_date = serializers.DateField(required=False)
    currency = serializers.CharField(max_length=3)
    discount_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))
    tax_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))
    shipping_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))
    other_charges = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))
    customer_reference = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    internal_notes = serializers.CharField(required=False, allow_blank=True, default="")
    # Phase 19 — see SalesOrder.applied_coupon_code's own docstring. Not
    # authoritative here; apps.promotions re-validates it for real at confirm time.
    applied_coupon_code = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    source = serializers.ChoiceField(choices=OrderSource.by_hand(), required=False, allow_blank=True, default="")
    lines = SalesOrderLineInputSerializer(many=True, required=False, default=list)


class SalesOrderUpdateSerializer(serializers.Serializer):
    warehouse_id = serializers.UUIDField(required=False)
    branch_id = serializers.UUIDField(required=False, allow_null=True)
    currency = serializers.CharField(max_length=3, required=False)
    discount_amount = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    tax_amount = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    shipping_amount = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    other_charges = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    customer_reference = serializers.CharField(max_length=100, required=False, allow_blank=True)
    notes = serializers.CharField(required=False, allow_blank=True)
    internal_notes = serializers.CharField(required=False, allow_blank=True)
    applied_coupon_code = serializers.CharField(max_length=50, required=False, allow_blank=True)
    source = serializers.ChoiceField(choices=OrderSource.by_hand(), required=False, allow_blank=True)

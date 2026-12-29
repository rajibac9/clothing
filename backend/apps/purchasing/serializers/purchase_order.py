"""
`PurchaseOrderSerializer`/`PurchaseOrderLineSerializer.to_representation()`
strip every monetary field unless the caller holds
`purchasing.purchase_order_cost.view` — the same pattern
`ProductSerializer` (Phase 06) and `SupplierProductSerializer` (Phase 09)
already established, applied here to a whole cluster of cost-adjacent
fields at once (spec section 52).
"""

from decimal import Decimal

from rest_framework import serializers

from apps.products.piece_fields import PieceFieldsMixin
from apps.roles.engine import has_permission

from ..models import PurchaseOrder, PurchaseOrderLine

LINE_COST_FIELDS = ("unit_cost", "discount_amount", "tax_amount", "line_subtotal", "line_total")
PO_COST_FIELDS = ("currency", "subtotal", "discount_amount", "tax_amount", "shipping_amount", "other_charges", "total_amount")


class PurchaseOrderLineSerializer(PieceFieldsMixin, serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)
    product_id = serializers.UUIDField(source="product.public_id", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    variant_id = serializers.SerializerMethodField()
    supplier_product_id = serializers.SerializerMethodField()
    remaining_quantity = serializers.DecimalField(max_digits=14, decimal_places=4, read_only=True)
    is_fully_received = serializers.BooleanField(read_only=True)

    class Meta:
        model = PurchaseOrderLine
        fields = [
            "id",
            "product_id",
            "product_name",
            "variant_id",
            "options",
            "image_url",
            "supplier_product_id",
            "description",
            "supplier_sku",
            "quantity",
            "received_quantity",
            "remaining_quantity",
            "is_fully_received",
            "unit_cost",
            "discount_amount",
            "tax_amount",
            "line_subtotal",
            "line_total",
            "expected_delivery_date",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_variant_id(self, obj):
        return str(obj.variant.public_id) if obj.variant_id else None

    def get_supplier_product_id(self, obj):
        return str(obj.supplier_product.public_id) if obj.supplier_product_id else None

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        if not has_permission(getattr(request, "user", None), getattr(request, "tenant", None), "purchasing.purchase_order_cost.view"):
            for field in LINE_COST_FIELDS:
                data.pop(field, None)
        return data


class PurchaseOrderSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    supplier_id = serializers.UUIDField(source="supplier.public_id", read_only=True)
    supplier_name = serializers.CharField(source="supplier.name", read_only=True)
    warehouse_id = serializers.UUIDField(source="warehouse.public_id", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    created_by_email = serializers.SerializerMethodField()
    lines = PurchaseOrderLineSerializer(many=True, read_only=True)
    is_editable = serializers.BooleanField(read_only=True)

    class Meta:
        model = PurchaseOrder
        fields = [
            "id",
            "po_number",
            "supplier_id",
            "supplier_name",
            "warehouse_id",
            "warehouse_name",
            "status",
            "is_editable",
            "order_date",
            "expected_delivery_date",
            "supplier_reference",
            "currency",
            "subtotal",
            "discount_amount",
            "tax_amount",
            "shipping_amount",
            "other_charges",
            "total_amount",
            "notes",
            "internal_notes",
            "created_by_email",
            "lines",
            "submitted_at",
            "approved_at",
            "sent_at",
            "cancelled_at",
            "closed_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_created_by_email(self, obj):
        return obj.created_by.email if obj.created_by_id else None

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        user = getattr(request, "user", None)
        tenant = getattr(request, "tenant", None)
        if not has_permission(user, tenant, "purchasing.purchase_order_cost.view"):
            for field in PO_COST_FIELDS:
                data.pop(field, None)
            # internal_notes often carries commercial negotiation
            # context too — gated alongside cost, not general PO view.
            data.pop("internal_notes", None)
        return data


class PurchaseOrderLineInputSerializer(serializers.Serializer):
    product_id = serializers.UUIDField(required=False)
    variant_id = serializers.UUIDField(required=False)
    supplier_product_id = serializers.UUIDField(required=False, allow_null=True)
    description = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    quantity = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0.0001"))
    unit_cost = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True, min_value=Decimal("0"))
    discount_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))
    tax_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))
    expected_delivery_date = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if not attrs.get("product_id") and not attrs.get("variant_id"):
            raise serializers.ValidationError({"product_id": "Either product_id or variant_id is required."})
        return attrs


class PurchaseOrderLineUpdateSerializer(serializers.Serializer):
    quantity = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0.0001"), required=False)
    unit_cost = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    discount_amount = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    tax_amount = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    expected_delivery_date = serializers.DateField(required=False, allow_null=True)
    description = serializers.CharField(max_length=255, required=False, allow_blank=True)
    notes = serializers.CharField(required=False, allow_blank=True)


class PurchaseOrderCreateSerializer(serializers.Serializer):
    supplier_id = serializers.UUIDField()
    warehouse_id = serializers.UUIDField()
    order_date = serializers.DateField(required=False)
    expected_delivery_date = serializers.DateField(required=False, allow_null=True)
    supplier_reference = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    currency = serializers.CharField(max_length=3, required=False, allow_blank=True)
    discount_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))
    tax_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))
    shipping_amount = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))
    other_charges = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, min_value=Decimal("0"), default=Decimal("0"))
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    internal_notes = serializers.CharField(required=False, allow_blank=True, default="")
    lines = PurchaseOrderLineInputSerializer(many=True, required=False, default=list)


class PurchaseOrderUpdateSerializer(serializers.Serializer):
    warehouse_id = serializers.UUIDField(required=False)
    expected_delivery_date = serializers.DateField(required=False, allow_null=True)
    supplier_reference = serializers.CharField(max_length=100, required=False, allow_blank=True)
    currency = serializers.CharField(max_length=3, required=False)
    discount_amount = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    tax_amount = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    shipping_amount = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    other_charges = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"), required=False)
    notes = serializers.CharField(required=False, allow_blank=True)
    internal_notes = serializers.CharField(required=False, allow_blank=True)

from decimal import Decimal

from rest_framework import serializers

from apps.products.piece_fields import PieceFieldsMixin

from ..models import GoodsReceipt, GoodsReceiptLine


class GoodsReceiptLineSerializer(PieceFieldsMixin, serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)
    purchase_order_line_id = serializers.IntegerField(read_only=True)
    product_id = serializers.UUIDField(source="product.public_id", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    variant_id = serializers.SerializerMethodField()
    unit_code = serializers.CharField(source="unit.code", read_only=True, default=None)

    class Meta:
        model = GoodsReceiptLine
        fields = [
            "id",
            "purchase_order_line_id",
            "product_id",
            "product_name",
            "variant_id",
            "options",
            "image_url",
            "quantity",
            "unit_code",
            "notes",
            "created_at",
        ]
        read_only_fields = fields

    def get_variant_id(self, obj):
        return str(obj.variant.public_id) if obj.variant_id else None


class GoodsReceiptSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    purchase_order_id = serializers.UUIDField(source="purchase_order.public_id", read_only=True)
    po_number = serializers.CharField(source="purchase_order.po_number", read_only=True)
    warehouse_id = serializers.UUIDField(source="warehouse.public_id", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    received_by_email = serializers.SerializerMethodField()
    lines = GoodsReceiptLineSerializer(many=True, read_only=True)

    class Meta:
        model = GoodsReceipt
        fields = [
            "id",
            "purchase_order_id",
            "po_number",
            "warehouse_id",
            "warehouse_name",
            "receipt_number",
            "status",
            "receipt_date",
            "supplier_delivery_note",
            "received_by_email",
            "notes",
            "lines",
            "posted_at",
            "cancelled_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_received_by_email(self, obj):
        return obj.received_by.email if obj.received_by_id else None


class GoodsReceiptLineInputSerializer(serializers.Serializer):
    purchase_order_line_id = serializers.IntegerField()
    quantity = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0.0001"))
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class GoodsReceiptCreateSerializer(serializers.Serializer):
    purchase_order_id = serializers.UUIDField()
    warehouse_id = serializers.UUIDField(required=False, allow_null=True)
    receipt_date = serializers.DateField(required=False)
    supplier_delivery_note = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    idempotency_key = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    lines = GoodsReceiptLineInputSerializer(many=True)

    def validate_lines(self, value):
        if not value:
            raise serializers.ValidationError("A goods receipt must include at least one line.")
        return value


class GoodsReceiptUpdateSerializer(serializers.Serializer):
    supplier_delivery_note = serializers.CharField(max_length=100, required=False, allow_blank=True)
    notes = serializers.CharField(required=False, allow_blank=True)

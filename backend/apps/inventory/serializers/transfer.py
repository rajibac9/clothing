from decimal import Decimal

from rest_framework import serializers

from apps.products.piece_fields import PieceFieldsMixin

from ..models import StockTransfer, StockTransferLine


class StockTransferLineInputSerializer(serializers.Serializer):
    product_id = serializers.UUIDField(required=False)
    variant_id = serializers.UUIDField(required=False)
    quantity = serializers.DecimalField(max_digits=16, decimal_places=4, min_value=Decimal("0.0001"))

    def validate(self, attrs):
        if not attrs.get("product_id") and not attrs.get("variant_id"):
            raise serializers.ValidationError({"product_id": "Either product_id or variant_id is required."})
        return attrs


class StockTransferLineSerializer(PieceFieldsMixin, serializers.ModelSerializer):
    piece_holder = "item"

    product_id = serializers.SerializerMethodField()
    variant_id = serializers.SerializerMethodField()
    sku = serializers.CharField(source="item.sku", read_only=True)
    product_base_name = serializers.CharField(source="item.product.name", read_only=True)
    product_name = serializers.CharField(source="item.display_name", read_only=True)

    class Meta:
        model = StockTransferLine
        fields = ["id", "product_id", "variant_id", "sku", "product_name", "options", "image_url", "product_base_name", "quantity"]
        read_only_fields = fields

    def get_product_id(self, obj):
        return str(obj.item.product.public_id)

    def get_variant_id(self, obj):
        return str(obj.item.variant.public_id) if obj.item.variant_id else None


class StockTransferSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    source_warehouse_id = serializers.UUIDField(source="source_warehouse.public_id", read_only=True)
    source_warehouse_name = serializers.CharField(source="source_warehouse.name", read_only=True)
    destination_warehouse_id = serializers.UUIDField(source="destination_warehouse.public_id", read_only=True)
    destination_warehouse_name = serializers.CharField(source="destination_warehouse.name", read_only=True)
    lines = StockTransferLineSerializer(many=True, read_only=True)
    requested_by_email = serializers.SerializerMethodField()

    class Meta:
        model = StockTransfer
        fields = [
            "id",
            "source_warehouse_id",
            "source_warehouse_name",
            "destination_warehouse_id",
            "destination_warehouse_name",
            "status",
            "reference",
            "notes",
            "lines",
            "requested_by_email",
            "approved_at",
            "completed_at",
            "cancelled_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_requested_by_email(self, obj):
        return obj.requested_by.email if obj.requested_by_id else None


class StockTransferCreateSerializer(serializers.Serializer):
    source_warehouse_id = serializers.UUIDField()
    destination_warehouse_id = serializers.UUIDField()
    reference = serializers.CharField(required=False, allow_blank=True, default="", max_length=64)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    lines = StockTransferLineInputSerializer(many=True)

    def validate_lines(self, value):
        if not value:
            raise serializers.ValidationError("A transfer must have at least one line.")
        return value


class StockTransferUpdateSerializer(serializers.Serializer):
    reference = serializers.CharField(required=False, allow_blank=True, max_length=64)
    notes = serializers.CharField(required=False, allow_blank=True)
    lines = StockTransferLineInputSerializer(many=True, required=False)

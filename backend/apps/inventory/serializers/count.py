from rest_framework import serializers

from apps.products.piece_fields import PieceFieldsMixin

from ..models import StockCount, StockCountLine


class StockCountLineSerializer(PieceFieldsMixin, serializers.ModelSerializer):
    piece_holder = "item"

    product_id = serializers.SerializerMethodField()
    variant_id = serializers.SerializerMethodField()
    sku = serializers.CharField(source="item.sku", read_only=True)
    product_base_name = serializers.CharField(source="item.product.name", read_only=True)
    product_name = serializers.CharField(source="item.display_name", read_only=True)

    class Meta:
        model = StockCountLine
        fields = ["id", "product_id", "variant_id", "sku", "product_name", "options", "image_url", "product_base_name", "counted_quantity", "expected_quantity", "difference"]
        read_only_fields = ["id", "product_id", "variant_id", "sku", "product_name", "expected_quantity", "difference"]

    def get_product_id(self, obj):
        return str(obj.item.product.public_id)

    def get_variant_id(self, obj):
        return str(obj.item.variant.public_id) if obj.item.variant_id else None


class StockCountSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    warehouse_id = serializers.UUIDField(source="warehouse.public_id", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    lines = StockCountLineSerializer(many=True, read_only=True)
    created_by_email = serializers.SerializerMethodField()
    finalized_by_email = serializers.SerializerMethodField()

    class Meta:
        model = StockCount
        fields = [
            "id",
            "warehouse_id",
            "warehouse_name",
            "status",
            "notes",
            "lines",
            "created_by_email",
            "finalized_by_email",
            "finalized_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_created_by_email(self, obj):
        return obj.created_by.email if obj.created_by_id else None

    def get_finalized_by_email(self, obj):
        return obj.finalized_by.email if obj.finalized_by_id else None


class StockCountItemInputSerializer(serializers.Serializer):
    product_id = serializers.UUIDField(required=False)
    variant_id = serializers.UUIDField(required=False)

    def validate(self, attrs):
        if not attrs.get("product_id") and not attrs.get("variant_id"):
            raise serializers.ValidationError({"product_id": "Either product_id or variant_id is required."})
        return attrs


class StockCountCreateSerializer(serializers.Serializer):
    warehouse_id = serializers.UUIDField()
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    items = StockCountItemInputSerializer(many=True)

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError("A stock count must include at least one item.")
        return value


class StockCountLineQuantityInputSerializer(serializers.Serializer):
    """One entry of the finalize-ready `{"lines": [...]}}` payload for
    POST .../counts/{id}/count-lines/ (set counted quantities)."""

    product_id = serializers.UUIDField(required=False)
    variant_id = serializers.UUIDField(required=False)
    counted_quantity = serializers.DecimalField(max_digits=16, decimal_places=4, min_value=0)

    def validate(self, attrs):
        if not attrs.get("product_id") and not attrs.get("variant_id"):
            raise serializers.ValidationError({"product_id": "Either product_id or variant_id is required."})
        return attrs


class StockCountSetQuantitiesSerializer(serializers.Serializer):
    lines = StockCountLineQuantityInputSerializer(many=True)

    def validate_lines(self, value):
        if not value:
            raise serializers.ValidationError("At least one line is required.")
        return value

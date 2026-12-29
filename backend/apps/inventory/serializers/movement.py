from rest_framework import serializers

from apps.products.piece_fields import PieceFieldsMixin

from ..models import StockMovement


class StockMovementSerializer(PieceFieldsMixin, serializers.ModelSerializer):
    piece_holder = "item"

    id = serializers.UUIDField(source="public_id", read_only=True)
    warehouse_id = serializers.UUIDField(source="warehouse.public_id", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    product_id = serializers.SerializerMethodField()
    variant_id = serializers.SerializerMethodField()
    sku = serializers.CharField(source="item.sku", read_only=True)
    product_base_name = serializers.CharField(source="item.product.name", read_only=True)
    unit_code = serializers.SerializerMethodField()
    performed_by_email = serializers.SerializerMethodField()

    class Meta:
        model = StockMovement
        fields = [
            "id",
            "warehouse_id",
            "warehouse_name",
            "product_id",
            "variant_id",
            "sku",
            "options",
            "image_url",
            "product_base_name",
            "unit_code",
            "movement_type",
            "quantity",
            "reference_type",
            "reference_id",
            "reason",
            "notes",
            "performed_by_email",
            "occurred_at",
            "created_at",
        ]
        read_only_fields = fields

    def get_product_id(self, obj):
        return str(obj.item.product.public_id)

    def get_variant_id(self, obj):
        return str(obj.item.variant.public_id) if obj.item.variant_id else None

    def get_unit_code(self, obj):
        return obj.unit.code if obj.unit_id else None

    def get_performed_by_email(self, obj):
        return obj.performed_by.email if obj.performed_by_id else None

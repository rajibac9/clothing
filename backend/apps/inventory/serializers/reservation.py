from decimal import Decimal

from rest_framework import serializers

from ..models import StockReservation


class StockReservationSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    warehouse_id = serializers.UUIDField(source="warehouse.public_id", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    product_id = serializers.SerializerMethodField()
    variant_id = serializers.SerializerMethodField()
    sku = serializers.CharField(source="item.sku", read_only=True)
    reserved_by_email = serializers.SerializerMethodField()
    released_by_email = serializers.SerializerMethodField()
    remaining_quantity = serializers.DecimalField(max_digits=16, decimal_places=4, read_only=True)

    class Meta:
        model = StockReservation
        fields = [
            "id",
            "warehouse_id",
            "warehouse_name",
            "product_id",
            "variant_id",
            "sku",
            "quantity",
            "released_quantity",
            "remaining_quantity",
            "status",
            "reference_type",
            "reference_id",
            "notes",
            "reserved_by_email",
            "released_by_email",
            "released_at",
            "created_at",
        ]
        read_only_fields = fields

    def get_product_id(self, obj):
        return str(obj.item.product.public_id)

    def get_variant_id(self, obj):
        return str(obj.item.variant.public_id) if obj.item.variant_id else None

    def get_reserved_by_email(self, obj):
        return obj.reserved_by.email if obj.reserved_by_id else None

    def get_released_by_email(self, obj):
        return obj.released_by.email if obj.released_by_id else None


class StockReservationCreateSerializer(serializers.Serializer):
    warehouse_id = serializers.UUIDField()
    product_id = serializers.UUIDField(required=False)
    variant_id = serializers.UUIDField(required=False)
    quantity = serializers.DecimalField(max_digits=16, decimal_places=4, min_value=Decimal("0.0001"))
    reference_type = serializers.CharField(required=False, allow_blank=True, default="", max_length=50)
    reference_id = serializers.CharField(required=False, allow_blank=True, default="", max_length=64)
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if not attrs.get("product_id") and not attrs.get("variant_id"):
            raise serializers.ValidationError({"product_id": "Either product_id or variant_id is required."})
        return attrs

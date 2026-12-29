from decimal import Decimal

from rest_framework import serializers

from apps.products.piece_fields import PieceFieldsMixin

from ..models import SalesFulfillment, SalesFulfillmentLine


class SalesFulfillmentLineSerializer(PieceFieldsMixin, serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)
    sales_order_line_id = serializers.IntegerField(read_only=True)
    product_id = serializers.UUIDField(source="product.public_id", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    variant_id = serializers.SerializerMethodField()
    unit_code = serializers.CharField(source="unit.code", read_only=True, default=None)

    class Meta:
        model = SalesFulfillmentLine
        fields = [
            "id",
            "sales_order_line_id",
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


class SalesFulfillmentSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    sales_order_id = serializers.UUIDField(source="sales_order.public_id", read_only=True)
    order_number = serializers.CharField(source="sales_order.order_number", read_only=True)
    warehouse_id = serializers.UUIDField(source="warehouse.public_id", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    fulfilled_by_email = serializers.SerializerMethodField()
    lines = SalesFulfillmentLineSerializer(many=True, read_only=True)

    class Meta:
        model = SalesFulfillment
        fields = [
            "id",
            "sales_order_id",
            "order_number",
            "warehouse_id",
            "warehouse_name",
            "fulfillment_number",
            "status",
            "notes",
            "lines",
            "fulfilled_by_email",
            "fulfilled_at",
            "cancelled_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_fulfilled_by_email(self, obj):
        return obj.fulfilled_by.email if obj.fulfilled_by_id else None


class SalesFulfillmentLineInputSerializer(serializers.Serializer):
    sales_order_line_id = serializers.IntegerField()
    quantity = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0.0001"))
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class SalesFulfillmentCreateSerializer(serializers.Serializer):
    sales_order_id = serializers.UUIDField()
    warehouse_id = serializers.UUIDField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    idempotency_key = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    lines = SalesFulfillmentLineInputSerializer(many=True)

    def validate_lines(self, value):
        if not value:
            raise serializers.ValidationError("A sales fulfillment must include at least one line.")
        return value


class SalesFulfillmentUpdateSerializer(serializers.Serializer):
    notes = serializers.CharField(required=False, allow_blank=True)

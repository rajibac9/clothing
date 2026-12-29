"""
InventoryBalance is never directly writable by a client for its
quantity fields (Phase 08 spec section 41) — `InventoryBalanceSerializer`
is read-only end to end. `InventoryBalanceSettingsSerializer` is the one
narrow exception: reorder_level/reorder_quantity/allow_negative_stock
are configuration, not quantity, and are gated behind
`inventory.settings.manage` at the view layer (never
on_hand_quantity/reserved_quantity, which stay unreachable from any
serializer in this app).
"""

from rest_framework import serializers

from apps.products.piece_fields import PieceFieldsMixin

from ..models import InventoryBalance


class InventoryBalanceSerializer(PieceFieldsMixin, serializers.ModelSerializer):
    piece_holder = "item"

    id = serializers.UUIDField(source="public_id", read_only=True)
    warehouse_id = serializers.UUIDField(source="warehouse.public_id", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    branch_id = serializers.SerializerMethodField()
    branch_name = serializers.SerializerMethodField()
    product_id = serializers.SerializerMethodField()
    variant_id = serializers.SerializerMethodField()
    sku = serializers.CharField(source="item.sku", read_only=True)
    barcode = serializers.CharField(source="item.barcode", read_only=True)
    product_name = serializers.CharField(source="item.display_name", read_only=True)
    product_base_name = serializers.CharField(source="item.product.name", read_only=True)
    category_name = serializers.SerializerMethodField()
    brand_name = serializers.SerializerMethodField()
    variant_attributes = serializers.SerializerMethodField()
    unit_code = serializers.SerializerMethodField()
    available_quantity = serializers.DecimalField(max_digits=16, decimal_places=4, read_only=True)
    is_low_stock = serializers.BooleanField(read_only=True)

    class Meta:
        model = InventoryBalance
        fields = [
            "id",
            "warehouse_id",
            "warehouse_name",
            "branch_id",
            "branch_name",
            "product_id",
            "variant_id",
            "sku",
            "barcode",
            "product_name",
            "product_base_name",
            "category_name",
            "brand_name",
            "variant_attributes",
            "options",
            "image_url",
            "unit_code",
            "on_hand_quantity",
            "reserved_quantity",
            "available_quantity",
            "reorder_level",
            "reorder_quantity",
            "allow_negative_stock",
            "is_active",
            "is_low_stock",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_branch_id(self, obj):
        return str(obj.warehouse.branch.public_id) if obj.warehouse.branch_id else None

    def get_branch_name(self, obj):
        return obj.warehouse.branch.name if obj.warehouse.branch_id else None

    def get_product_id(self, obj):
        return str(obj.item.product.public_id)

    def get_variant_id(self, obj):
        return str(obj.item.variant.public_id) if obj.item.variant_id else None

    def get_category_name(self, obj):
        cat = obj.item.product.category
        return cat.name if cat else None

    def get_brand_name(self, obj):
        brand = obj.item.product.brand
        return brand.name if brand else None

    def get_variant_attributes(self, obj):
        variant = obj.item.variant
        if not variant:
            return []
        return [
            {
                "attribute_code": av.attribute.code,
                "attribute_name": av.attribute.name,
                "option_code": av.option.code,
                "option_value": av.option.value,
            }
            for av in variant.attribute_values.all()
        ]

    def get_unit_code(self, obj):
        unit = obj.item.unit
        return unit.code if unit else None


class InventoryBalanceSettingsSerializer(serializers.Serializer):
    """Input for PATCH .../inventory/{id}/settings/ — the narrow,
    explicitly-gated exception described in this module's docstring."""

    reorder_level = serializers.DecimalField(max_digits=16, decimal_places=4, min_value=0, required=False)
    reorder_quantity = serializers.DecimalField(max_digits=16, decimal_places=4, min_value=0, required=False)
    allow_negative_stock = serializers.BooleanField(required=False)

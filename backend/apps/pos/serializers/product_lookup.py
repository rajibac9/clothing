from rest_framework import serializers


class POSProductLookupSerializer(serializers.Serializer):
    """Shapes the plain dict `services/product_lookup.py` returns — read
    only, never a ModelSerializer (the result blends Product/Variant/
    InventoryBalance fields into one POS-shaped row)."""

    product_id = serializers.UUIDField()
    variant_id = serializers.UUIDField(allow_null=True)
    product_name = serializers.CharField()
    display_name = serializers.CharField()
    options = serializers.CharField(allow_blank=True)
    sku = serializers.CharField()
    barcode = serializers.CharField()
    unit_price = serializers.DecimalField(max_digits=14, decimal_places=4)
    unit_code = serializers.CharField(allow_null=True)
    is_active = serializers.BooleanField()
    on_hand_quantity = serializers.DecimalField(max_digits=16, decimal_places=4)
    available_quantity = serializers.DecimalField(max_digits=16, decimal_places=4)
    image_url = serializers.CharField(allow_null=True)


class POSProductSearchQuerySerializer(serializers.Serializer):
    q = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    warehouse_id = serializers.UUIDField(required=False)

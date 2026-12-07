"""
ProductVariant serializers.

Cost-price gating reuses the exact same `products.product_cost.view`
permission Phase 06 defined for Product — see the Phase 07 report for
why a variant's cost price isn't a separate permission code: "cost
price" is one sensitive concept spanning both, not two.
"""

from rest_framework import serializers

from apps.roles.engine import has_permission

from ..models import ProductVariant


class ProductVariantAttributeValueSerializer(serializers.Serializer):
    attribute_code = serializers.CharField(source="attribute.code", read_only=True)
    attribute_name = serializers.CharField(source="attribute.name", read_only=True)
    option_code = serializers.CharField(source="option.code", read_only=True)
    option_value = serializers.CharField(source="option.value", read_only=True)


class ProductVariantImageSerializer(serializers.Serializer):
    """`image_url` is the WRITE field for the legacy external-URL create
    path (unchanged since Phase 07); `to_representation` below always
    reads back `instance.resolved_url` instead, so an image UPLOADED
    through Phase 23's new `file`-based path renders identically to a
    URL-referenced one — every existing caller of this serializer keeps
    working unchanged either way."""

    id = serializers.IntegerField(read_only=True)
    image_url = serializers.URLField()
    alt_text = serializers.CharField(required=False, allow_blank=True, default="")
    sort_order = serializers.IntegerField(required=False, default=0)
    is_primary = serializers.BooleanField(read_only=True)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["image_url"] = instance.resolved_url
        return data


class ProductVariantSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    product_id = serializers.SerializerMethodField()
    display_name = serializers.CharField(read_only=True)
    effective_selling_price = serializers.DecimalField(max_digits=14, decimal_places=4, read_only=True)
    effective_cost_price = serializers.DecimalField(max_digits=14, decimal_places=4, read_only=True)
    effective_compare_at_price = serializers.DecimalField(max_digits=14, decimal_places=4, read_only=True)
    is_effectively_active = serializers.BooleanField(read_only=True)
    attributes = ProductVariantAttributeValueSerializer(source="attribute_values", many=True, read_only=True)
    primary_image = serializers.SerializerMethodField()
    images = ProductVariantImageSerializer(many=True, read_only=True)

    class Meta:
        model = ProductVariant
        fields = [
            "id",
            "product_id",
            "sku",
            "barcode",
            "cost_price",
            "selling_price",
            "compare_at_price",
            "effective_cost_price",
            "effective_selling_price",
            "effective_compare_at_price",
            "status",
            "is_effectively_active",
            "display_name",
            "attributes",
            "primary_image",
            "images",
            "metadata",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "product_id",
            "status",
            "effective_cost_price",
            "effective_selling_price",
            "effective_compare_at_price",
            "is_effectively_active",
            "display_name",
            "attributes",
            "primary_image",
            "images",
            "created_at",
            "updated_at",
        ]

    def get_product_id(self, obj):
        return str(obj.product.public_id)

    def get_primary_image(self, obj):
        image = obj.primary_image
        return ProductVariantImageSerializer(image).data if image else None

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        user = getattr(request, "user", None)
        tenant = getattr(request, "tenant", None)
        if not has_permission(user, tenant, "products.product_cost.view"):
            data.pop("cost_price", None)
            data.pop("effective_cost_price", None)
        return data


class VariantAttributePairInputSerializer(serializers.Serializer):
    attribute_code = serializers.CharField()
    option_code = serializers.CharField()


class ProductVariantCreateSerializer(serializers.Serializer):
    sku = serializers.CharField(max_length=64)
    barcode = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    cost_price = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True, default=None)
    selling_price = serializers.DecimalField(
        max_digits=14, decimal_places=4, required=False, allow_null=True, default=None
    )
    compare_at_price = serializers.DecimalField(
        max_digits=14, decimal_places=4, required=False, allow_null=True, default=None
    )
    metadata = serializers.JSONField(required=False, default=dict)
    attributes = VariantAttributePairInputSerializer(many=True, required=False, default=list)


class ProductVariantUpdateSerializer(serializers.Serializer):
    """No `status` — lifecycle transitions go through the dedicated
    activate/deactivate/archive actions, same rule as Product (Phase 06
    spec section 67)."""

    sku = serializers.CharField(max_length=64, required=False)
    barcode = serializers.CharField(max_length=64, required=False, allow_blank=True)
    cost_price = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True)
    selling_price = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True)
    compare_at_price = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True)
    metadata = serializers.JSONField(required=False)
    attributes = VariantAttributePairInputSerializer(many=True, required=False)


class BulkAttributeSelectionSerializer(serializers.Serializer):
    attribute_id = serializers.UUIDField()
    option_ids = serializers.ListField(child=serializers.UUIDField(), allow_empty=False)


class BulkVariantPreviewInputSerializer(serializers.Serializer):
    attribute_selections = BulkAttributeSelectionSerializer(many=True, allow_empty=False)
    sku_prefix = serializers.CharField(max_length=32, required=False, allow_blank=True)
    default_cost_price = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True)
    default_selling_price = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True)
    default_compare_at_price = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True)
    auto_generate_barcodes = serializers.BooleanField(required=False, default=True)


class BulkVariantItemInputSerializer(serializers.Serializer):
    sku = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    barcode = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    cost_price = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True, default=None)
    selling_price = serializers.DecimalField(
        max_digits=14, decimal_places=4, required=False, allow_null=True, default=None
    )
    compare_at_price = serializers.DecimalField(
        max_digits=14, decimal_places=4, required=False, allow_null=True, default=None
    )
    status = serializers.ChoiceField(choices=["draft", "active", "inactive"], required=False, default="active")
    opening_stock = serializers.DecimalField(
        max_digits=16, decimal_places=4, min_value=0, required=False, allow_null=True, default=None
    )
    reorder_level = serializers.DecimalField(
        max_digits=16, decimal_places=4, min_value=0, required=False, allow_null=True, default=None
    )
    metadata = serializers.JSONField(required=False, default=dict)
    attributes = VariantAttributePairInputSerializer(many=True, allow_empty=False)


class BulkVariantCreateInputSerializer(serializers.Serializer):
    items = BulkVariantItemInputSerializer(many=True, allow_empty=False)
    warehouse_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    auto_generate_barcodes = serializers.BooleanField(required=False, default=False)
    skip_existing = serializers.BooleanField(required=False, default=True)


class BarcodeLabelItemSpecSerializer(serializers.Serializer):
    variant_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    product_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    quantity = serializers.IntegerField(min_value=1, max_value=500, required=False, default=1)


class BarcodeLabelsInputSerializer(serializers.Serializer):
    items = BarcodeLabelItemSpecSerializer(many=True, allow_empty=False)
    template = serializers.ChoiceField(
        choices=["thermal_50x25", "thermal_38x25", "a4_24", "a4_40"],
        required=False,
        default="thermal_50x25",
    )
    output_format = serializers.ChoiceField(choices=["pdf", "json"], required=False, default="pdf")
    include_store_name = serializers.BooleanField(required=False, default=True)
    include_price = serializers.BooleanField(required=False, default=True)
    include_sku = serializers.BooleanField(required=False, default=True)
    include_attributes = serializers.BooleanField(required=False, default=True)
    auto_assign_missing = serializers.BooleanField(required=False, default=True)

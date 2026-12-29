"""
Product serializers.

Cost-price visibility (Phase 06 spec sections 28, 52) is handled in
`ProductSerializer.to_representation()` rather than via two separate
List/Detail serializer classes — one serializer, one field
conditionally removed based on whether the caller holds
`products.product_cost.view` in the current tenant. This means the
gating logic lives in exactly one place regardless of whether the
product is being viewed via list or retrieve.
"""

from rest_framework import serializers

from apps.roles.engine import has_permission

from ..models import ImageRole, Product, ProductStatus, ProductType


class ProductAttributeValueSerializer(serializers.Serializer):
    """Read-only nested representation of one attribute value on a product."""

    attribute_code = serializers.CharField(source="attribute.code", read_only=True)
    attribute_name = serializers.CharField(source="attribute.name", read_only=True)
    data_type = serializers.CharField(source="attribute.data_type", read_only=True)
    value = serializers.SerializerMethodField()

    def get_value(self, obj):
        return obj.display_value()


class ProductImageSerializer(serializers.Serializer):
    """`image_url` is the WRITE field for the legacy external-URL create
    path (unchanged since Phase 06); `to_representation` below always
    reads back `instance.resolved_url` instead, so an image UPLOADED
    through Phase 23's new `file`-based path renders identically to a
    URL-referenced one — every existing caller of this serializer keeps
    working unchanged either way."""

    id = serializers.IntegerField(read_only=True)
    image_url = serializers.URLField()
    alt_text = serializers.CharField(required=False, allow_blank=True, default="", max_length=255)
    sort_order = serializers.IntegerField(required=False, default=0, min_value=0)
    role = serializers.ChoiceField(choices=ImageRole.choices, required=False, default=ImageRole.PHOTO)
    is_primary = serializers.BooleanField(read_only=True)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["image_url"] = instance.resolved_url
        return data


class ProductImageDetailsSerializer(serializers.Serializer):
    """Everything about a photo except the photo: the fields an upload sends
    beside its file, and the fields PATCH may correct afterwards."""

    alt_text = serializers.CharField(required=False, allow_blank=True, max_length=255)
    sort_order = serializers.IntegerField(required=False, min_value=0)
    role = serializers.ChoiceField(choices=ImageRole.choices, required=False)


class ProductSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    category_id = serializers.SerializerMethodField()
    brand_id = serializers.SerializerMethodField()
    unit_id = serializers.SerializerMethodField()
    primary_image = serializers.SerializerMethodField()
    images = ProductImageSerializer(many=True, read_only=True)
    attributes = ProductAttributeValueSerializer(source="attribute_values", many=True, read_only=True)
    has_variants = serializers.SerializerMethodField(
        help_text="Derived from whether any ProductVariant rows exist (Phase 07) — never a stored flag "
        "that could drift out of sync (spec section 30)."
    )

    class Meta:
        model = Product
        fields = [
            "id",
            "name",
            "slug",
            "sku",
            "barcode",
            "short_description",
            "description",
            "category_id",
            "brand_id",
            "unit_id",
            "product_type",
            "cost_price",
            "selling_price",
            "compare_at_price",
            "tax_inclusive",
            "status",
            "has_variants",
            "metadata",
            "primary_image",
            "images",
            "attributes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "slug",
            "status",
            "has_variants",
            "primary_image",
            "images",
            "attributes",
            "created_at",
            "updated_at",
        ]

    def get_has_variants(self, obj):
        return obj.variants.exclude(status=ProductStatus.ARCHIVED).exists()

    def get_category_id(self, obj):
        return str(obj.category.public_id) if obj.category_id else None

    def get_brand_id(self, obj):
        return str(obj.brand.public_id) if obj.brand_id else None

    def get_unit_id(self, obj):
        return str(obj.unit.public_id) if obj.unit_id else None

    def get_primary_image(self, obj):
        image = obj.primary_image
        return ProductImageSerializer(image).data if image else None

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        user = getattr(request, "user", None)
        tenant = getattr(request, "tenant", None)
        if not has_permission(user, tenant, "products.product_cost.view"):
            data.pop("cost_price", None)
        return data


class ProductAttributeInputSerializer(serializers.Serializer):
    attribute_code = serializers.CharField()
    value = serializers.JSONField()


class ProductCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255)
    slug = serializers.SlugField(max_length=280, required=False)
    sku = serializers.CharField(max_length=64)
    barcode = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    short_description = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    description = serializers.CharField(required=False, allow_blank=True, default="")
    category_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    brand_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    unit_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    product_type = serializers.ChoiceField(choices=ProductType.choices, required=False, default=ProductType.PHYSICAL)
    cost_price = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, default=0)
    selling_price = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, default=0)
    compare_at_price = serializers.DecimalField(
        max_digits=14, decimal_places=4, required=False, allow_null=True, default=None
    )
    tax_inclusive = serializers.BooleanField(required=False, default=True)
    status = serializers.ChoiceField(
        choices=[ProductStatus.DRAFT, ProductStatus.ACTIVE], required=False, default=ProductStatus.DRAFT
    )
    metadata = serializers.JSONField(required=False, default=dict)
    attributes = ProductAttributeInputSerializer(many=True, required=False, default=list)


class ProductUpdateSerializer(serializers.Serializer):
    """No `status` here — lifecycle transitions go through dedicated
    actions (activate/deactivate/archive), never a general field edit
    (Phase 06 spec section 67)."""

    name = serializers.CharField(max_length=255, required=False)
    sku = serializers.CharField(max_length=64, required=False)
    barcode = serializers.CharField(max_length=64, required=False, allow_blank=True)
    short_description = serializers.CharField(max_length=500, required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True)
    category_id = serializers.UUIDField(required=False, allow_null=True)
    brand_id = serializers.UUIDField(required=False, allow_null=True)
    unit_id = serializers.UUIDField(required=False, allow_null=True)
    product_type = serializers.ChoiceField(choices=ProductType.choices, required=False)
    cost_price = serializers.DecimalField(max_digits=14, decimal_places=4, required=False)
    selling_price = serializers.DecimalField(max_digits=14, decimal_places=4, required=False)
    compare_at_price = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True)
    tax_inclusive = serializers.BooleanField(required=False)
    metadata = serializers.JSONField(required=False)
    attributes = ProductAttributeInputSerializer(many=True, required=False)

"""
`SupplierProductSerializer.to_representation()` strips `unit_cost` (and
its `currency`/`effective_currency` companions, since currency without
a cost figure to attach it to is meaningless context) unless the caller
holds `suppliers.product_cost.view` — the exact pattern
`ProductSerializer` established in Phase 06 (see that module's own
docstring), applied to a second, independently-gatable cost field
(Phase 09 spec section 32).
"""

from decimal import Decimal

from rest_framework import serializers

from apps.products.piece_fields import PieceFieldsMixin
from apps.roles.engine import has_permission

from ..models import SupplierProduct


class SupplierProductSerializer(PieceFieldsMixin, serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    supplier_id = serializers.UUIDField(source="supplier.public_id", read_only=True)
    supplier_name = serializers.CharField(source="supplier.name", read_only=True)
    product_id = serializers.UUIDField(source="product.public_id", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    variant_id = serializers.SerializerMethodField()
    effective_currency = serializers.CharField(read_only=True)

    class Meta:
        model = SupplierProduct
        fields = [
            "id",
            "supplier_id",
            "supplier_name",
            "product_id",
            "product_name",
            "options",
            "image_url",
            "variant_id",
            "supplier_sku",
            "supplier_barcode",
            "unit_cost",
            "currency",
            "effective_currency",
            "minimum_order_quantity",
            "order_multiple",
            "lead_time_days",
            "is_preferred",
            "is_active",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_variant_id(self, obj):
        return str(obj.variant.public_id) if obj.variant_id else None

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        user = getattr(request, "user", None)
        tenant = getattr(request, "tenant", None)
        if not has_permission(user, tenant, "suppliers.product_cost.view"):
            data.pop("unit_cost", None)
            data.pop("currency", None)
            data.pop("effective_currency", None)
        return data


class SupplierProductCreateSerializer(serializers.Serializer):
    supplier_id = serializers.UUIDField()
    product_id = serializers.UUIDField(required=False)
    variant_id = serializers.UUIDField(required=False)
    supplier_sku = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    supplier_barcode = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    unit_cost = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True, min_value=Decimal("0"))
    currency = serializers.CharField(max_length=3, required=False, allow_blank=True, default="")
    minimum_order_quantity = serializers.DecimalField(
        max_digits=14, decimal_places=4, required=False, allow_null=True, min_value=Decimal("0.0001")
    )
    order_multiple = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True, min_value=Decimal("0.0001"))
    lead_time_days = serializers.IntegerField(required=False, allow_null=True, min_value=0)
    is_preferred = serializers.BooleanField(required=False, default=False)
    is_active = serializers.BooleanField(required=False, default=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if not attrs.get("product_id") and not attrs.get("variant_id"):
            raise serializers.ValidationError({"product_id": "Either product_id or variant_id is required."})
        return attrs


class SupplierProductUpdateSerializer(serializers.Serializer):
    supplier_sku = serializers.CharField(max_length=64, required=False, allow_blank=True)
    supplier_barcode = serializers.CharField(max_length=64, required=False, allow_blank=True)
    unit_cost = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True, min_value=Decimal("0"))
    currency = serializers.CharField(max_length=3, required=False, allow_blank=True)
    minimum_order_quantity = serializers.DecimalField(
        max_digits=14, decimal_places=4, required=False, allow_null=True, min_value=Decimal("0.0001")
    )
    order_multiple = serializers.DecimalField(max_digits=14, decimal_places=4, required=False, allow_null=True, min_value=Decimal("0.0001"))
    lead_time_days = serializers.IntegerField(required=False, allow_null=True, min_value=0)
    is_preferred = serializers.BooleanField(required=False)
    is_active = serializers.BooleanField(required=False)
    notes = serializers.CharField(required=False, allow_blank=True)

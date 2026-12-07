from rest_framework import serializers

from ..models import Supplier, SupplierType
from .address import SupplierAddressSerializer
from .contact import SupplierContactSerializer


class SupplierSerializer(serializers.ModelSerializer):
    """Read representation — used for both list and retrieve, per this
    project's established convention (Phase 07's ProductVariantSerializer
    does the same). Includes nested contacts/addresses and a
    `product_count`, matching the spec's own suggested detail response
    (section 34)."""

    id = serializers.UUIDField(source="public_id", read_only=True)
    contacts = SupplierContactSerializer(many=True, read_only=True)
    addresses = SupplierAddressSerializer(many=True, read_only=True)
    product_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Supplier
        fields = [
            "id",
            "name",
            "code",
            "supplier_type",
            "legal_name",
            "registration_number",
            "tax_number",
            "email",
            "phone",
            "website",
            "description",
            "currency",
            "payment_terms",
            "status",
            "is_preferred",
            "notes",
            "contacts",
            "addresses",
            "product_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class SupplierCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255)
    code = serializers.CharField(max_length=32, required=False)
    supplier_type = serializers.ChoiceField(choices=SupplierType.choices, required=False)
    legal_name = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    registration_number = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    tax_number = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    website = serializers.URLField(required=False, allow_blank=True, default="")
    description = serializers.CharField(required=False, allow_blank=True, default="")
    currency = serializers.CharField(max_length=3, required=False, allow_blank=True, default="")
    payment_terms = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    is_preferred = serializers.BooleanField(required=False, default=False)
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class SupplierUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255, required=False)
    code = serializers.CharField(max_length=32, required=False)
    supplier_type = serializers.ChoiceField(choices=SupplierType.choices, required=False)
    legal_name = serializers.CharField(max_length=255, required=False, allow_blank=True)
    registration_number = serializers.CharField(max_length=100, required=False, allow_blank=True)
    tax_number = serializers.CharField(max_length=100, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    website = serializers.URLField(required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True)
    currency = serializers.CharField(max_length=3, required=False, allow_blank=True)
    payment_terms = serializers.CharField(max_length=100, required=False, allow_blank=True)
    is_preferred = serializers.BooleanField(required=False)
    notes = serializers.CharField(required=False, allow_blank=True)
    # `status` is deliberately absent — same rule as Product/ProductVariant
    # (Development Rule 24): only activate/deactivate/suspend/DELETE
    # (archive) may change it, never a bare PATCH field edit.

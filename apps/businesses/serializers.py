"""
BusinessProfile serializers.

`tenant` is never a client-writable field on any of these — the profile
always belongs to `request.tenant` (from HasTenantContext), never a
tenant the client names (Phase 05 spec sections 5, 26, 38).
"""

from rest_framework import serializers

from apps.tenants.serializers import TenantSerializer

from .models import BusinessProfile, BusinessType


class BusinessProfileSerializer(serializers.ModelSerializer):
    """Read/update representation. Embeds the owning Tenant's own
    public fields (name, currency, timezone, ...) read-only, so a client
    doesn't need a second request to render a full business page."""

    tenant = TenantSerializer(read_only=True)

    class Meta:
        model = BusinessProfile
        fields = [
            "tenant",
            "business_type",
            "registration_number",
            "tax_number",
            "website",
            "description",
            "address_line_1",
            "address_line_2",
            "city",
            "state_province",
            "postal_code",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["tenant", "created_at", "updated_at"]


class BusinessProfileWriteSerializer(serializers.Serializer):
    """Shared validation for create and update — `tenant` is deliberately
    absent; the view supplies it from request.tenant."""

    business_type = serializers.ChoiceField(choices=BusinessType.choices, required=False)
    registration_number = serializers.CharField(max_length=100, required=False, allow_blank=True)
    tax_number = serializers.CharField(max_length=100, required=False, allow_blank=True)
    website = serializers.URLField(required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True)
    address_line_1 = serializers.CharField(max_length=255, required=False, allow_blank=True)
    address_line_2 = serializers.CharField(max_length=255, required=False, allow_blank=True)
    city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    state_province = serializers.CharField(max_length=100, required=False, allow_blank=True)
    postal_code = serializers.CharField(max_length=20, required=False, allow_blank=True)

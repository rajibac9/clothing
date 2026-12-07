"""
Tenant & membership serializers.

`Tenant.public_id` is exposed to clients simply as `id` — the internal,
sequential primary key is never serialized anywhere; frontend code should
never need to know it exists.
"""

from django.contrib.auth import get_user_model
from rest_framework import serializers

from .models import Tenant, TenantMembership, TenantStatus
from .services import TenantService

User = get_user_model()


class MinimalUserSerializer(serializers.ModelSerializer):
    # public_id, not the internal pk — same convention as Tenant.id.
    id = serializers.UUIDField(source="public_id", read_only=True)

    class Meta:
        model = User
        fields = ["id", "email", "first_name", "last_name"]
        read_only_fields = fields


class TenantSerializer(serializers.ModelSerializer):
    """List/retrieve/update representation. `slug` and `status` are
    read-only here — see README / Phase 02 report for why (slug is an
    identifier meant to stay stable; status transitions are a lifecycle
    operation, not a routine field edit)."""

    id = serializers.UUIDField(source="public_id", read_only=True)

    class Meta:
        model = Tenant
        fields = [
            "id",
            "name",
            "slug",
            "legal_name",
            "email",
            "phone",
            "logo",
            "country",
            "timezone",
            "currency",
            "language",
            "status",
            "settings",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "slug", "status", "created_at", "updated_at"]


class TenantCreateSerializer(serializers.ModelSerializer):
    """
    Create-only representation. Delegates to TenantService.create_tenant
    rather than DRF's default `Model.objects.create()` so tenant creation
    stays transactional and always grants the initial OWNER membership —
    see services.py.

    The creator (`request.user`, who must already be a Super Admin — see
    permissions.IsSuperAdmin) becomes the tenant's initial owner. Phase 02
    does not support creating a tenant on behalf of a *different* user;
    see the Phase 02 report for why.
    """

    id = serializers.UUIDField(source="public_id", read_only=True)
    slug = serializers.SlugField(
        required=False, help_text="Optional. Auto-generated from name if omitted."
    )
    status = serializers.ChoiceField(choices=TenantStatus.choices, required=False)

    class Meta:
        model = Tenant
        fields = [
            "id",
            "name",
            "slug",
            "legal_name",
            "email",
            "phone",
            "logo",
            "country",
            "timezone",
            "currency",
            "language",
            "status",
            "settings",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def create(self, validated_data):
        owner = self.context["request"].user
        return TenantService.create_tenant(owner=owner, **validated_data)


class TenantMembershipSerializer(serializers.ModelSerializer):
    user = MinimalUserSerializer(read_only=True)
    # RBAC roles (Phase 04) held on this membership — separate from the
    # `role` field below, which is Phase 02's own minimal owner/member
    # flag. See apps/roles/models.py's module docstring for why both exist.
    rbac_roles = serializers.SlugRelatedField(source="roles", slug_field="code", many=True, read_only=True)

    class Meta:
        model = TenantMembership
        fields = ["id", "user", "role", "rbac_roles", "status", "joined_at", "created_at"]
        read_only_fields = fields


class TenantContextSerializer(serializers.Serializer):
    """
    Response shape for GET /api/v1/tenants/current/ — the frontend
    contract Phase 04 spec section 49 asks for: current user, tenant,
    roles, and effective permissions in one response, so the frontend
    never has to compute authorization itself.
    """

    tenant = TenantSerializer(read_only=True)
    role = serializers.SerializerMethodField()
    membership_status = serializers.SerializerMethodField()
    roles = serializers.SerializerMethodField()
    permissions = serializers.SerializerMethodField()

    def get_role(self, obj):
        membership = obj.get("membership")
        return membership.role if membership else "superadmin"

    def get_membership_status(self, obj):
        membership = obj.get("membership")
        return membership.status if membership else None

    def get_roles(self, obj):
        membership = obj.get("membership")
        if membership is None:
            return ["SUPER_ADMIN"]
        return list(membership.roles.filter(is_active=True).values_list("code", flat=True))

    def get_permissions(self, obj):
        from apps.roles.engine import get_effective_permissions

        request = self.context.get("request")
        user = request.user if request else None
        return sorted(get_effective_permissions(user, obj.get("tenant")))

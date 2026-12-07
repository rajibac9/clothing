from rest_framework import serializers

from .models import Permission, Role


class PermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Permission
        fields = ["code", "name", "description", "module", "resource", "action"]
        read_only_fields = fields


class RoleSerializer(serializers.ModelSerializer):
    """List/retrieve representation. `permission_codes` is a flat list —
    the shape a future role-builder UI (spec section 51) can render
    directly grouped by module without another round trip."""

    permission_codes = serializers.SlugRelatedField(
        source="permissions", slug_field="code", many=True, read_only=True
    )
    is_custom = serializers.SerializerMethodField()

    class Meta:
        model = Role
        fields = ["id", "name", "code", "description", "is_system", "is_custom", "is_active", "permission_codes", "created_at", "updated_at"]
        read_only_fields = ["id", "code", "is_system", "is_custom", "created_at", "updated_at"]

    def get_is_custom(self, obj):
        return obj.tenant_id is not None


class RoleCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    code = serializers.SlugField(max_length=100, required=False)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    permission_codes = serializers.ListField(child=serializers.CharField(), required=False, default=list)


class RoleUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    permission_codes = serializers.ListField(child=serializers.CharField(), required=False)
    is_active = serializers.BooleanField(required=False)


class RoleAssignmentActionSerializer(serializers.Serializer):
    """Body for PATCH .../members/{membership_id}/roles/ — an explicit
    verb rather than trying to diff a full role list server-side, so the
    intent (grant vs. revoke) is never ambiguous."""

    action = serializers.ChoiceField(choices=["assign", "remove"])
    role_code = serializers.CharField()

from django.contrib import admin

from .models import Permission, Role, RolePermission, TenantMembershipRole


class RolePermissionInline(admin.TabularInline):
    model = RolePermission
    extra = 0
    fields = ["permission", "granted_by", "created_at"]
    readonly_fields = ["granted_by", "created_at"]
    autocomplete_fields = ["permission"]


@admin.register(Permission)
class PermissionAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "module", "action", "is_system"]
    list_filter = ["module", "action", "is_system"]
    search_fields = ["code", "name"]
    readonly_fields = ["code", "created_at", "updated_at"]

    def has_add_permission(self, request):
        # Permissions are seeded via `manage.py seed_rbac` only — see
        # Phase 04 spec sections 31/37.
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Role)
class RoleAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "tenant", "is_system", "is_active", "created_at"]
    list_filter = ["is_system", "is_active"]
    search_fields = ["name", "code", "tenant__name"]
    readonly_fields = ["created_at", "updated_at"]
    autocomplete_fields = ["tenant"]
    inlines = [RolePermissionInline]

    def has_delete_permission(self, request, obj=None):
        # Deactivate (is_active=False) instead — see RoleService.deactivate_role.
        return False


@admin.register(TenantMembershipRole)
class TenantMembershipRoleAdmin(admin.ModelAdmin):
    list_display = ["membership", "role", "assigned_by", "assigned_at"]
    list_filter = ["role"]
    search_fields = ["membership__user__email", "membership__tenant__name", "role__name"]
    readonly_fields = ["assigned_at"]
    autocomplete_fields = ["membership", "role", "assigned_by"]

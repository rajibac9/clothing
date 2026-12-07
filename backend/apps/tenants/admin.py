from django.contrib import admin

from .models import Tenant, TenantMembership


class TenantMembershipInline(admin.TabularInline):
    model = TenantMembership
    extra = 0
    fields = ["user", "role", "status", "joined_at"]
    readonly_fields = ["joined_at"]
    autocomplete_fields = ["user"]


@admin.register(Tenant)
class TenantAdmin(admin.ModelAdmin):
    list_display = ["name", "slug", "status", "country", "currency", "created_at"]
    list_filter = ["status", "country", "currency"]
    search_fields = ["name", "slug", "legal_name", "email", "public_id"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    inlines = [TenantMembershipInline]

    def has_delete_permission(self, request, obj=None):
        # Tenants are lifecycle-managed via `status`, never hard-deleted —
        # see Phase 02 spec sections 20 and 34.
        return False


@admin.register(TenantMembership)
class TenantMembershipAdmin(admin.ModelAdmin):
    list_display = ["tenant", "user", "role", "status", "joined_at"]
    list_filter = ["role", "status"]
    search_fields = ["tenant__name", "tenant__slug", "user__email", "user__first_name", "user__last_name"]
    readonly_fields = ["created_at", "updated_at"]
    autocomplete_fields = ["tenant", "user"]

    def has_delete_permission(self, request, obj=None):
        return False

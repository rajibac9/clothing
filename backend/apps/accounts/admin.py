from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin

from .models import LoginEvent, User


@admin.register(User)
class UserAdmin(DjangoUserAdmin):
    """
    Adapted from Django's stock UserAdmin, which assumes a `username`
    field this model doesn't have.
    """

    ordering = ["email"]
    list_display = ["email", "first_name", "last_name", "status", "is_staff", "is_superuser", "created_at"]
    list_filter = ["status", "is_staff", "is_superuser"]
    search_fields = ["email", "first_name", "last_name"]
    readonly_fields = ["public_id", "is_active", "email_verified_at", "last_login", "created_at", "updated_at"]

    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Personal info", {"fields": ("first_name", "last_name", "phone")}),
        (
            "Status & permissions",
            {"fields": ("status", "is_active", "is_staff", "is_superuser", "groups", "user_permissions")},
        ),
        ("Verification", {"fields": ("email_verified_at",)}),
        ("Important dates", {"fields": ("last_login", "created_at", "updated_at")}),
    )
    add_fieldsets = (
        (None, {"classes": ("wide",), "fields": ("email", "password1", "password2")}),
    )

    def has_delete_permission(self, request, obj=None):
        # Accounts are lifecycle-managed via `status`, never hard-deleted —
        # consistent with Tenant's own admin policy from Phase 02.
        return False


@admin.register(LoginEvent)
class LoginEventAdmin(admin.ModelAdmin):
    list_display = ["email", "success", "reason", "ip_address", "created_at"]
    list_filter = ["success", "reason"]
    search_fields = ["email", "ip_address"]
    readonly_fields = [f.name for f in LoginEvent._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

from django.contrib import admin

from .models import Branch


@admin.register(Branch)
class BranchAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "business", "is_active", "is_default", "created_at"]
    list_filter = ["is_active", "is_default"]
    search_fields = ["name", "code", "business__tenant__name"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    autocomplete_fields = ["business"]

    def has_delete_permission(self, request, obj=None):
        # Deactivate instead — see BranchService.deactivate_branch.
        return False

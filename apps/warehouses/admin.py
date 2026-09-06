from django.contrib import admin

from .models import Warehouse


@admin.register(Warehouse)
class WarehouseAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "business", "branch", "warehouse_type", "is_active", "is_default"]
    list_filter = ["warehouse_type", "is_active", "is_default"]
    search_fields = ["name", "code", "business__tenant__name"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    autocomplete_fields = ["business", "branch"]

    def has_delete_permission(self, request, obj=None):
        # Deactivate instead — see WarehouseService.deactivate_warehouse.
        return False

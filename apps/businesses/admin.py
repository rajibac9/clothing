from django.contrib import admin

from .models import BusinessProfile


@admin.register(BusinessProfile)
class BusinessProfileAdmin(admin.ModelAdmin):
    list_display = ["tenant", "business_type", "city", "created_at"]
    list_filter = ["business_type"]
    search_fields = ["tenant__name", "tenant__slug", "registration_number", "tax_number"]
    readonly_fields = ["created_at", "updated_at"]
    autocomplete_fields = ["tenant"]

    def has_delete_permission(self, request, obj=None):
        # Deactivate via Tenant.status instead — see the module docstring
        # in apps/businesses/models.py.
        return False

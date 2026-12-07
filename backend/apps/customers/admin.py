"""
Customer administration (Phase 11 spec section 62). `notes`/
`date_of_birth`/`tax_number` stay regular, editable fields here — the
same reasoning `apps/suppliers/admin.py` documents: Django Admin is
already an is_staff/is_superuser surface, not RBAC-gated per role, so
the real sensitive-field enforcement is `CustomerSerializer`'s
API-level gating, unaffected by this. Every lifecycle model here
follows the same `has_delete_permission()` convention every prior
phase's admin uses.
"""

from django.contrib import admin

from .models import Customer, CustomerAddress, CustomerGroup


class CustomerAddressInline(admin.TabularInline):
    model = CustomerAddress
    extra = 0
    fields = ["address_type", "label", "city", "country", "is_primary", "is_active"]


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    list_display = ["display_name", "customer_number", "customer_type", "status", "customer_group", "tenant", "created_at"]
    list_filter = ["status", "customer_type"]
    search_fields = [
        "customer_number",
        "first_name",
        "last_name",
        "company_name",
        "email",
        "phone",
        "mobile_phone",
        "tax_number",
        "registration_number",
        "tenant__name",
    ]
    readonly_fields = ["public_id", "customer_number", "created_at", "updated_at"]
    autocomplete_fields = ["tenant", "customer_group"]
    inlines = [CustomerAddressInline]

    def has_delete_permission(self, request, obj=None):
        # Archive via status instead — see services/customers.py.
        return False


@admin.register(CustomerGroup)
class CustomerGroupAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "is_active", "tenant"]
    list_filter = ["is_active"]
    search_fields = ["name", "code", "tenant__name"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    autocomplete_fields = ["tenant"]

    def has_delete_permission(self, request, obj=None):
        # Deactivate instead — historical customers keep their FK (PROTECT).
        return False


@admin.register(CustomerAddress)
class CustomerAddressAdmin(admin.ModelAdmin):
    list_display = ["customer", "address_type", "city", "country", "is_primary", "is_active"]
    list_filter = ["address_type", "is_primary", "is_active"]
    search_fields = ["customer__first_name", "customer__last_name", "customer__company_name", "city", "country"]
    autocomplete_fields = ["customer"]

    def has_delete_permission(self, request, obj=None):
        return False

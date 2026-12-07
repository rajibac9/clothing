"""
Supplier administration (Phase 09 spec section 53). `unit_cost` stays a
regular editable field here — Django Admin is already a
`is_superuser`/`is_staff` surface, not a per-role RBAC-gated one, so
there is no "unauthorized cashier" scenario to defend against inside
it; the real enforcement point is `SupplierProductSerializer`'s
API-level gating (spec section 32), unaffected by this. Every
lifecycle-bearing model here follows the same has_delete_permission()
convention every prior phase's admin uses — deactivate/archive via the
service layer's own transitions, never a bare admin delete.
"""

from django.contrib import admin

from .models import Supplier, SupplierAddress, SupplierContact, SupplierProduct


class SupplierContactInline(admin.TabularInline):
    model = SupplierContact
    extra = 0
    fields = ["first_name", "last_name", "job_title", "email", "phone", "is_primary", "is_active"]


class SupplierAddressInline(admin.TabularInline):
    model = SupplierAddress
    extra = 0
    fields = ["address_type", "label", "city", "country", "is_primary", "is_active"]


@admin.register(Supplier)
class SupplierAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "supplier_type", "status", "is_preferred", "tenant", "created_at"]
    list_filter = ["status", "supplier_type", "is_preferred"]
    search_fields = ["name", "code", "email", "phone", "tax_number", "registration_number", "tenant__name"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    autocomplete_fields = ["tenant"]
    inlines = [SupplierContactInline, SupplierAddressInline]

    def has_delete_permission(self, request, obj=None):
        # Archive via status instead — see SupplierService.archive_supplier.
        return False


@admin.register(SupplierContact)
class SupplierContactAdmin(admin.ModelAdmin):
    list_display = ["__str__", "supplier", "job_title", "email", "is_primary", "is_active"]
    list_filter = ["is_primary", "is_active"]
    search_fields = ["first_name", "last_name", "email", "supplier__name"]
    autocomplete_fields = ["supplier"]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(SupplierAddress)
class SupplierAddressAdmin(admin.ModelAdmin):
    list_display = ["supplier", "address_type", "city", "country", "is_primary", "is_active"]
    list_filter = ["address_type", "is_primary", "is_active"]
    search_fields = ["supplier__name", "city", "country"]
    autocomplete_fields = ["supplier"]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(SupplierProduct)
class SupplierProductAdmin(admin.ModelAdmin):
    list_display = ["supplier", "product", "variant", "unit_cost", "currency", "is_preferred", "is_active"]
    list_filter = ["is_preferred", "is_active"]
    search_fields = ["supplier__name", "product__name", "product__sku", "variant__sku", "supplier_sku"]
    autocomplete_fields = ["tenant", "supplier", "product", "variant"]
    readonly_fields = ["public_id", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        return False

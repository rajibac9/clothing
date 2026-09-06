from django.contrib import admin

from .models import AttributeDefinition, Brand, Category, Product, ProductImage, Unit


class ProductImageInline(admin.TabularInline):
    model = ProductImage
    extra = 0
    fields = ["image_url", "alt_text", "sort_order", "is_primary"]


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ["name", "sku", "barcode", "category", "brand", "status", "tenant", "created_at"]
    list_filter = ["status", "product_type", "tax_inclusive"]
    search_fields = ["name", "sku", "barcode", "tenant__name"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    autocomplete_fields = ["tenant", "category", "brand", "unit"]
    inlines = [ProductImageInline]

    def has_delete_permission(self, request, obj=None):
        # Archive via status instead — see ProductService.archive_product.
        return False


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ["name", "slug", "parent", "tenant", "is_active", "sort_order"]
    list_filter = ["is_active"]
    search_fields = ["name", "slug", "tenant__name"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    autocomplete_fields = ["tenant", "parent"]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Brand)
class BrandAdmin(admin.ModelAdmin):
    list_display = ["name", "slug", "tenant", "is_active"]
    list_filter = ["is_active"]
    search_fields = ["name", "slug", "tenant__name"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    autocomplete_fields = ["tenant"]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Unit)
class UnitAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "symbol", "decimal_precision", "is_system", "tenant", "is_active"]
    list_filter = ["is_system", "is_active"]
    search_fields = ["name", "code", "tenant__name"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    autocomplete_fields = ["tenant"]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(AttributeDefinition)
class AttributeDefinitionAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "data_type", "tenant", "is_active"]
    list_filter = ["data_type", "is_active"]
    search_fields = ["name", "code", "tenant__name"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    autocomplete_fields = ["tenant"]

    def has_delete_permission(self, request, obj=None):
        return False

from django.contrib import admin

from .models import (
    AttributeDefinition,
    AttributeOption,
    Brand,
    Category,
    Product,
    ProductImage,
    ProductVariant,
    ProductVariantAttributeValue,
    ProductVariantImage,
    Unit,
)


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


class AttributeOptionInline(admin.TabularInline):
    model = AttributeOption
    extra = 0
    fields = ["value", "code", "sort_order", "is_active"]
    readonly_fields = ["code"]


@admin.register(AttributeDefinition)
class AttributeDefinitionAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "data_type", "is_variant_attribute", "tenant", "is_active"]
    list_filter = ["data_type", "is_variant_attribute", "is_active"]
    search_fields = ["name", "code", "tenant__name"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    autocomplete_fields = ["tenant"]
    inlines = [AttributeOptionInline]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(AttributeOption)
class AttributeOptionAdmin(admin.ModelAdmin):
    list_display = ["value", "code", "attribute", "sort_order", "is_active"]
    list_filter = ["is_active"]
    search_fields = ["value", "code", "attribute__name", "attribute__tenant__name"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    autocomplete_fields = ["attribute"]

    def has_delete_permission(self, request, obj=None):
        return False


class ProductVariantImageInline(admin.TabularInline):
    model = ProductVariantImage
    extra = 0
    fields = ["image_url", "alt_text", "sort_order", "is_primary"]


class ProductVariantAttributeValueInline(admin.TabularInline):
    model = ProductVariantAttributeValue
    extra = 0
    fields = ["attribute", "option"]
    autocomplete_fields = ["attribute", "option"]


@admin.register(ProductVariant)
class ProductVariantAdmin(admin.ModelAdmin):
    list_display = ["sku", "product", "barcode", "status", "selling_price", "created_at"]
    list_filter = ["status"]
    search_fields = ["sku", "barcode", "product__name", "product__tenant__name"]
    readonly_fields = ["public_id", "combination_signature", "created_at", "updated_at"]
    autocomplete_fields = ["product"]
    inlines = [ProductVariantAttributeValueInline, ProductVariantImageInline]

    def has_delete_permission(self, request, obj=None):
        # Archive via status instead — see ProductVariantService.archive_variant.
        return False

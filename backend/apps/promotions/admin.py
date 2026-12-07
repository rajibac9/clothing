"""Promotions administration (Phase 19). `PromotionUsage` is read-only
even to an admin — it's the historical financial record spec section 69
says must never be destructively edited/deleted."""

from django.contrib import admin

from .models import (
    CouponCode,
    Promotion,
    PromotionBrandTarget,
    PromotionBranchTarget,
    PromotionCategoryTarget,
    PromotionCustomerGroupTarget,
    PromotionCustomerTarget,
    PromotionProductTarget,
    PromotionUsage,
    PromotionVariantTarget,
)


class PromotionProductTargetInline(admin.TabularInline):
    model = PromotionProductTarget
    extra = 0
    autocomplete_fields = ["product"]


class PromotionVariantTargetInline(admin.TabularInline):
    model = PromotionVariantTarget
    extra = 0
    autocomplete_fields = ["variant"]


class PromotionCategoryTargetInline(admin.TabularInline):
    model = PromotionCategoryTarget
    extra = 0
    autocomplete_fields = ["category"]


class PromotionBrandTargetInline(admin.TabularInline):
    model = PromotionBrandTarget
    extra = 0
    autocomplete_fields = ["brand"]


class PromotionCustomerTargetInline(admin.TabularInline):
    model = PromotionCustomerTarget
    extra = 0
    autocomplete_fields = ["customer"]


class PromotionCustomerGroupTargetInline(admin.TabularInline):
    model = PromotionCustomerGroupTarget
    extra = 0
    autocomplete_fields = ["customer_group"]


class PromotionBranchTargetInline(admin.TabularInline):
    model = PromotionBranchTarget
    extra = 0
    autocomplete_fields = ["branch"]


class CouponCodeInline(admin.TabularInline):
    model = CouponCode
    extra = 0
    fields = ["code", "usage_limit", "usage_limit_per_customer", "usage_count", "is_active"]
    readonly_fields = ["usage_count"]


@admin.register(Promotion)
class PromotionAdmin(admin.ModelAdmin):
    list_display = ["name", "promotion_type", "status", "priority", "business", "start_at", "end_at", "usage_count"]
    list_filter = ["status", "promotion_type", "stacking_policy", "channel_scope"]
    search_fields = ["name", "code", "business__tenant__name"]
    autocomplete_fields = ["business", "created_by", "updated_by"]
    readonly_fields = ["public_id", "usage_count", "created_at", "updated_at"]
    inlines = [
        PromotionProductTargetInline, PromotionVariantTargetInline, PromotionCategoryTargetInline, PromotionBrandTargetInline,
        PromotionCustomerTargetInline, PromotionCustomerGroupTargetInline, PromotionBranchTargetInline, CouponCodeInline,
    ]

    def has_delete_permission(self, request, obj=None):
        return obj is None or not obj.usages.exists()


@admin.register(CouponCode)
class CouponCodeAdmin(admin.ModelAdmin):
    list_display = ["code", "promotion", "business", "usage_count", "is_active"]
    list_filter = ["is_active"]
    search_fields = ["code", "promotion__name"]
    autocomplete_fields = ["business", "promotion", "created_by"]
    readonly_fields = ["public_id", "usage_count", "created_at", "updated_at"]


@admin.register(PromotionUsage)
class PromotionUsageAdmin(admin.ModelAdmin):
    list_display = ["promotion_name_snapshot", "sales_order", "customer", "discount_amount", "is_reversed", "used_at"]
    list_filter = ["is_reversed", "is_override"]
    search_fields = ["promotion_name_snapshot", "coupon_code_snapshot", "sales_order__order_number"]
    readonly_fields = [field.name for field in PromotionUsage._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

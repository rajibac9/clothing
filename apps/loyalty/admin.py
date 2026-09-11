"""Loyalty administration (Phase 20). `LoyaltyPointTransaction` is
read-only even to an admin — it's the immutable ledger (spec section 60)."""

from django.contrib import admin

from .models import LoyaltyAccount, LoyaltyPointTransaction, LoyaltyProgram, LoyaltyTier


class LoyaltyTierInline(admin.TabularInline):
    model = LoyaltyTier
    extra = 0
    fields = ["name", "code", "minimum_lifetime_points", "points_multiplier", "sort_order", "is_active"]


@admin.register(LoyaltyProgram)
class LoyaltyProgramAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "business", "is_active", "points_per_currency_unit", "redemption_value_per_point"]
    list_filter = ["is_active", "points_expiry_enabled"]
    search_fields = ["name", "code", "business__tenant__name"]
    autocomplete_fields = ["business", "created_by", "updated_by"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    inlines = [LoyaltyTierInline]

    def has_delete_permission(self, request, obj=None):
        return obj is None or not obj.accounts.exists()


@admin.register(LoyaltyTier)
class LoyaltyTierAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "program", "minimum_lifetime_points", "points_multiplier", "is_active"]
    list_filter = ["is_active"]
    search_fields = ["name", "code", "program__name"]
    autocomplete_fields = ["program"]
    readonly_fields = ["public_id", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        return obj is None or not obj.accounts.exists()


@admin.register(LoyaltyAccount)
class LoyaltyAccountAdmin(admin.ModelAdmin):
    list_display = ["account_number", "customer", "program", "status", "current_tier", "points_balance", "lifetime_points_earned"]
    list_filter = ["status"]
    search_fields = ["account_number", "customer__first_name", "customer__last_name", "customer__company_name"]
    autocomplete_fields = ["business", "customer", "program", "current_tier", "created_by"]
    readonly_fields = ["public_id", "account_number", "points_balance", "lifetime_points_earned", "lifetime_points_redeemed", "joined_at", "last_activity_at"]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(LoyaltyPointTransaction)
class LoyaltyPointTransactionAdmin(admin.ModelAdmin):
    list_display = ["loyalty_account", "transaction_type", "points", "balance_after", "reference_type", "reference_id", "created_at"]
    list_filter = ["transaction_type", "reference_type"]
    search_fields = ["loyalty_account__account_number", "reference_id"]
    readonly_fields = [field.name for field in LoyaltyPointTransaction._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

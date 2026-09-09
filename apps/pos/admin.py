"""
POS administration (Phase 13 spec section 71). `CashMovement` is
read-only from admin, matching its model-level immutability (see
models/cash_movement.py) — the same `StockMovement`/`GoodsReceipt`-style
convention this project applies to every immutable ledger row.
"""

from django.contrib import admin

from .models import CashMovement, POSCart, POSCartItem, POSRegister, POSSession


@admin.register(POSRegister)
class POSRegisterAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "branch", "warehouse", "is_active", "business"]
    list_filter = ["is_active"]
    search_fields = ["name", "code", "business__tenant__name"]
    autocomplete_fields = ["business", "branch", "warehouse"]
    readonly_fields = ["public_id", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        # Deactivate via the lifecycle instead — see services/registers.py.
        return False


class CashMovementInline(admin.TabularInline):
    model = CashMovement
    extra = 0
    fields = ["movement_type", "amount", "reason", "reference", "created_by", "created_at"]
    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(POSSession)
class POSSessionAdmin(admin.ModelAdmin):
    list_display = ["register", "cashier", "status", "opening_cash", "closing_cash", "cash_difference", "opened_at", "closed_at"]
    list_filter = ["status"]
    search_fields = ["register__name", "register__code", "cashier__email", "tenant__name"]
    autocomplete_fields = ["tenant", "register", "cashier", "closed_by"]
    readonly_fields = ["public_id", "opened_at", "expected_cash", "cash_difference", "created_at", "updated_at"]
    inlines = [CashMovementInline]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(CashMovement)
class CashMovementAdmin(admin.ModelAdmin):
    list_display = ["session", "movement_type", "amount", "created_by", "created_at"]
    list_filter = ["movement_type"]
    search_fields = ["session__register__name", "reference"]
    autocomplete_fields = ["session", "created_by"]
    readonly_fields = [f.name for f in CashMovement._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


class POSCartItemInline(admin.TabularInline):
    model = POSCartItem
    extra = 0
    fields = ["product", "variant", "quantity", "unit_price_override", "discount_amount"]
    autocomplete_fields = ["product", "variant"]


@admin.register(POSCart)
class POSCartAdmin(admin.ModelAdmin):
    list_display = ["public_id", "session", "customer", "status", "sales_order", "created_at"]
    list_filter = ["status", "tender_type"]
    search_fields = ["public_id", "session__register__name", "tenant__name"]
    autocomplete_fields = ["tenant", "session", "customer", "sales_order", "created_by"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    inlines = [POSCartItemInline]

    def has_delete_permission(self, request, obj=None):
        # Cancel via the lifecycle instead — see services/carts.py.
        return False

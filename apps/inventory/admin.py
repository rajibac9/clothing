"""
Inventory administration (Phase 08 spec section 50). StockMovement is
read-only from admin, matching its model-level immutability (see
models/movement.py) — no add/change/delete permission granted at all.
InventoryBalance's on_hand_quantity/reserved_quantity are readonly here
too, for the same reason no serializer in this app ever accepts them
directly (spec section 41); reorder_level/reorder_quantity/
allow_negative_stock remain editable — those are configuration, not
ledger state.
"""

from django.contrib import admin

from .models import (
    InventoryBalance,
    InventoryItem,
    InventorySettings,
    StockCount,
    StockCountLine,
    StockMovement,
    StockReservation,
    StockTransfer,
    StockTransferLine,
)


@admin.register(InventoryItem)
class InventoryItemAdmin(admin.ModelAdmin):
    list_display = ["__str__", "product", "variant"]
    search_fields = ["product__name", "product__sku", "variant__sku"]
    autocomplete_fields = ["product", "variant"]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(InventoryBalance)
class InventoryBalanceAdmin(admin.ModelAdmin):
    list_display = ["item", "warehouse", "on_hand_quantity", "reserved_quantity", "reorder_level", "is_active"]
    list_filter = ["is_active", "allow_negative_stock"]
    search_fields = ["item__product__name", "item__product__sku", "item__variant__sku", "warehouse__name"]
    autocomplete_fields = ["warehouse", "item"]
    readonly_fields = ["public_id", "on_hand_quantity", "reserved_quantity", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    list_display = ["item", "warehouse", "movement_type", "quantity", "occurred_at", "performed_by"]
    list_filter = ["movement_type", "reference_type"]
    search_fields = ["item__product__name", "item__product__sku", "item__variant__sku", "reference_id"]
    autocomplete_fields = ["tenant", "warehouse", "item", "unit", "performed_by"]
    readonly_fields = [field.name for field in StockMovement._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


class StockTransferLineInline(admin.TabularInline):
    model = StockTransferLine
    extra = 0


@admin.register(StockTransfer)
class StockTransferAdmin(admin.ModelAdmin):
    list_display = ["public_id", "source_warehouse", "destination_warehouse", "status", "created_at"]
    list_filter = ["status"]
    search_fields = ["public_id", "reference"]
    autocomplete_fields = ["tenant", "source_warehouse", "destination_warehouse"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    inlines = [StockTransferLineInline]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(StockReservation)
class StockReservationAdmin(admin.ModelAdmin):
    list_display = ["public_id", "item", "warehouse", "quantity", "status", "created_at"]
    list_filter = ["status"]
    search_fields = ["public_id", "reference_id"]
    autocomplete_fields = ["tenant", "warehouse", "item"]
    readonly_fields = ["public_id", "created_at"]

    def has_delete_permission(self, request, obj=None):
        return False


class StockCountLineInline(admin.TabularInline):
    model = StockCountLine
    extra = 0
    readonly_fields = ["expected_quantity", "difference"]


@admin.register(StockCount)
class StockCountAdmin(admin.ModelAdmin):
    list_display = ["public_id", "warehouse", "status", "created_at", "finalized_at"]
    list_filter = ["status"]
    search_fields = ["public_id"]
    autocomplete_fields = ["tenant", "warehouse"]
    readonly_fields = ["public_id", "created_at", "updated_at"]
    inlines = [StockCountLineInline]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(InventorySettings)
class InventorySettingsAdmin(admin.ModelAdmin):
    list_display = ["tenant", "default_allow_negative_stock"]
    autocomplete_fields = ["tenant"]

    def has_delete_permission(self, request, obj=None):
        return False

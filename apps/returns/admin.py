"""Returns administration (Phase 15)."""

from django.contrib import admin

from .models import ReturnReason, SalesReturn, SalesReturnLine


@admin.register(ReturnReason)
class ReturnReasonAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "tenant", "is_system", "is_active"]
    list_filter = ["is_system", "is_active"]
    search_fields = ["name", "code", "tenant__name"]
    autocomplete_fields = ["tenant"]
    readonly_fields = ["public_id", "is_system", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        # Deactivate via the lifecycle instead — see services/reasons.py.
        return False


class SalesReturnLineInline(admin.TabularInline):
    model = SalesReturnLine
    extra = 0
    fields = ["sales_order_line", "reason", "quantity", "is_restockable", "refund_amount"]
    autocomplete_fields = ["reason"]
    raw_id_fields = ["sales_order_line"]
    readonly_fields = ["refund_amount"]


@admin.register(SalesReturn)
class SalesReturnAdmin(admin.ModelAdmin):
    list_display = ["return_number", "sales_order", "status", "total_refund_amount", "tenant", "created_at"]
    list_filter = ["status"]
    search_fields = ["return_number", "sales_order__order_number", "tenant__name"]
    autocomplete_fields = ["tenant", "sales_order", "warehouse", "requested_by", "approved_by", "received_by", "rejected_by", "cancelled_by", "created_by"]
    readonly_fields = ["public_id", "return_number", "status", "total_refund_amount", "created_at", "updated_at"]
    inlines = [SalesReturnLineInline]

    def has_delete_permission(self, request, obj=None):
        # Cancel via the lifecycle instead — see services/returns.py.
        return False

"""
Sales administration (Phase 12 spec section 71). Money fields stay
regular/editable here for the same reason established in
apps/purchasing/admin.py: Django Admin is already an is_staff/
is_superuser surface, not RBAC-gated per role — real cost-visibility
enforcement is the serializers' API-level gating. Totals ARE readonly
though — never independently editable anywhere, always recalculated by
services/calculations.py.
"""

from django.contrib import admin

from .models import SalesFulfillment, SalesFulfillmentLine, SalesOrder, SalesOrderLine


class SalesOrderLineInline(admin.TabularInline):
    model = SalesOrderLine
    extra = 0
    fields = ["product", "variant", "quantity", "fulfilled_quantity", "unit_price", "line_total"]
    readonly_fields = ["fulfilled_quantity", "line_total"]
    autocomplete_fields = ["product", "variant"]


@admin.register(SalesOrder)
class SalesOrderAdmin(admin.ModelAdmin):
    list_display = ["order_number", "customer_name_snapshot", "warehouse", "status", "total_amount", "currency", "order_date"]
    list_filter = ["status", "currency"]
    search_fields = ["order_number", "customer_reference", "customer_name_snapshot", "customer_email_snapshot", "tenant__name"]
    autocomplete_fields = ["tenant", "customer", "branch", "warehouse", "created_by", "confirmed_by", "cancelled_by", "closed_by"]
    readonly_fields = ["public_id", "order_number", "subtotal", "total_amount", "created_at", "updated_at"]
    inlines = [SalesOrderLineInline]

    def has_delete_permission(self, request, obj=None):
        # Cancel via the status lifecycle instead — see services/sales_orders.py.
        return False


class SalesFulfillmentLineInline(admin.TabularInline):
    model = SalesFulfillmentLine
    extra = 0
    fields = ["sales_order_line", "product", "variant", "quantity", "unit"]
    raw_id_fields = ["sales_order_line"]
    autocomplete_fields = ["product", "variant", "unit"]


@admin.register(SalesFulfillment)
class SalesFulfillmentAdmin(admin.ModelAdmin):
    list_display = ["fulfillment_number", "sales_order", "warehouse", "status", "fulfilled_at"]
    list_filter = ["status"]
    search_fields = ["fulfillment_number", "sales_order__order_number", "tenant__name"]
    autocomplete_fields = ["tenant", "sales_order", "warehouse", "fulfilled_by", "cancelled_by"]
    readonly_fields = ["public_id", "fulfillment_number", "created_at", "updated_at"]
    inlines = [SalesFulfillmentLineInline]

    def has_delete_permission(self, request, obj=None):
        return False

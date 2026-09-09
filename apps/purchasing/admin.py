"""
Purchasing administration (Phase 10 spec section 57). Money fields stay
regular/editable here for the same reason established in
apps/suppliers/admin.py: Django Admin is already an is_staff/
is_superuser surface, not RBAC-gated per role — the real cost-visibility
enforcement is `PurchaseOrderSerializer`'s API-level gating, unaffected
by this. Totals (subtotal/total_amount/line_subtotal/line_total) ARE
readonly though, for a different reason: they are never independently
editable ANYWHERE, including here — always recalculated by
services/calculations.py, never a value a human (even a superuser) types
in directly. PurchaseOrderLine/GoodsReceiptLine are shown as inlines but
not independently deletable once the parent has left DRAFT — the
service layer's own `_require_editable`/status checks are the real
authority; admin simply avoids offering a delete button that would only
error out anyway once locked.
"""

from django.contrib import admin

from .models import DocumentSequence, GoodsReceipt, GoodsReceiptLine, PurchaseOrder, PurchaseOrderLine


class PurchaseOrderLineInline(admin.TabularInline):
    model = PurchaseOrderLine
    extra = 0
    fields = ["product", "variant", "supplier_sku", "quantity", "received_quantity", "unit_cost", "line_total"]
    readonly_fields = ["received_quantity", "line_total"]
    autocomplete_fields = ["product", "variant", "supplier_product"]


@admin.register(PurchaseOrder)
class PurchaseOrderAdmin(admin.ModelAdmin):
    list_display = ["po_number", "supplier", "warehouse", "status", "total_amount", "currency", "order_date"]
    list_filter = ["status", "currency"]
    search_fields = ["po_number", "supplier_reference", "supplier__name", "tenant__name"]
    autocomplete_fields = ["tenant", "supplier", "warehouse", "created_by", "approved_by", "sent_by", "cancelled_by", "closed_by"]
    readonly_fields = ["public_id", "po_number", "subtotal", "total_amount", "created_at", "updated_at"]
    inlines = [PurchaseOrderLineInline]

    def has_delete_permission(self, request, obj=None):
        # Cancel via the status lifecycle instead — see services/purchase_orders.py.
        return False


class GoodsReceiptLineInline(admin.TabularInline):
    model = GoodsReceiptLine
    extra = 0
    fields = ["purchase_order_line", "product", "variant", "quantity", "unit"]
    # purchase_order_line has no registered ModelAdmin of its own (it's
    # only ever managed as PurchaseOrderAdmin's inline) — autocomplete
    # requires one, so this stays a plain raw-id widget instead.
    raw_id_fields = ["purchase_order_line"]
    autocomplete_fields = ["product", "variant", "unit"]


@admin.register(GoodsReceipt)
class GoodsReceiptAdmin(admin.ModelAdmin):
    list_display = ["receipt_number", "purchase_order", "warehouse", "status", "receipt_date"]
    list_filter = ["status"]
    search_fields = ["receipt_number", "purchase_order__po_number", "supplier_delivery_note", "tenant__name"]
    autocomplete_fields = ["tenant", "purchase_order", "warehouse", "received_by", "posted_by", "cancelled_by"]
    readonly_fields = ["public_id", "receipt_number", "created_at", "updated_at"]
    inlines = [GoodsReceiptLineInline]

    def has_delete_permission(self, request, obj=None):
        # A POSTED receipt is never cancellable/deletable (immutable
        # inventory effect); a DRAFT one is cancelled via the API/service,
        # not admin delete, for the same audit-trail-consistency reason
        # every other lifecycle model in this project follows.
        return False


@admin.register(DocumentSequence)
class DocumentSequenceAdmin(admin.ModelAdmin):
    list_display = ["tenant", "document_type", "period_key", "last_number"]
    search_fields = ["tenant__name", "document_type"]
    autocomplete_fields = ["tenant"]
    readonly_fields = ["tenant", "document_type", "period_key", "last_number"]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

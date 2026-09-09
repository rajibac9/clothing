"""
Payments administration (Phase 14 spec section 61). `PaymentTransaction`
is fully read-only from admin, matching its model-level immutability
(see models/transaction.py's `save()`/`delete()` guards) — the same
`StockMovement`/`CashMovement`-style convention this project applies to
every immutable ledger row. `PaymentProvider.configuration_reference`
is a REFERENCE string only, never a secret, so it is safe to show here
(see models/provider.py's own docstring).
"""

from django.contrib import admin

from .models import Payment, PaymentMethod, PaymentProvider, PaymentTransaction


@admin.register(PaymentMethod)
class PaymentMethodAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "method_type", "tenant", "is_system", "is_active", "requires_provider"]
    list_filter = ["method_type", "is_system", "is_active", "requires_provider"]
    search_fields = ["name", "code", "tenant__name"]
    autocomplete_fields = ["tenant"]
    readonly_fields = ["public_id", "is_system", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        # Deactivate via the lifecycle instead — see services/payment_methods.py.
        return False


@admin.register(PaymentProvider)
class PaymentProviderAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "provider_type", "tenant", "is_active"]
    list_filter = ["provider_type", "is_active"]
    search_fields = ["name", "code", "tenant__name"]
    autocomplete_fields = ["tenant"]
    readonly_fields = ["public_id", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        return False


class PaymentTransactionInline(admin.TabularInline):
    model = PaymentTransaction
    fk_name = "payment"
    extra = 0
    fields = ["transaction_number", "transaction_type", "payment_method", "amount", "status", "initiated_at", "completed_at"]
    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ["public_id", "sales_order", "amount_due", "amount_paid", "amount_refunded", "status", "tenant"]
    list_filter = ["status", "currency"]
    search_fields = ["public_id", "sales_order__order_number", "tenant__name"]
    autocomplete_fields = ["tenant", "sales_order", "created_by"]
    readonly_fields = ["public_id", "amount_paid", "amount_refunded", "status", "created_at", "updated_at"]
    inlines = [PaymentTransactionInline]

    def has_delete_permission(self, request, obj=None):
        # Cancel via the lifecycle instead — see services/payments.py.
        return False


@admin.register(PaymentTransaction)
class PaymentTransactionAdmin(admin.ModelAdmin):
    list_display = ["transaction_number", "payment", "transaction_type", "payment_method", "amount", "status", "initiated_at"]
    list_filter = ["transaction_type", "status", "payment_method"]
    search_fields = ["transaction_number", "provider_transaction_id", "payment__public_id"]
    autocomplete_fields = ["tenant", "payment", "payment_method", "provider", "refund_of", "created_by"]
    readonly_fields = [f.name for f in PaymentTransaction._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

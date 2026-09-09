"""
Reusable read-only query helpers (spec section 39) — kept out of views
so a controller stays thin and a query is written once.
"""

from django.db.models import Q

from .models import Payment, PaymentMethod, PaymentProvider, PaymentTransaction, TransactionStatus, TransactionType


def get_payment_for_sales_order(sales_order):
    return Payment.objects.filter(sales_order=sales_order).first()


def transactions_for_payment(payment):
    return PaymentTransaction.objects.filter(payment=payment)


def successful_transactions_for_payment(payment):
    return PaymentTransaction.objects.filter(payment=payment, status=TransactionStatus.SUCCESS)


def active_payment_methods(tenant):
    return PaymentMethod.objects.filter(Q(tenant__isnull=True) | Q(tenant=tenant), is_active=True)


def payment_methods_for_tenant(tenant):
    return PaymentMethod.objects.filter(Q(tenant__isnull=True) | Q(tenant=tenant))


def providers_for_tenant(tenant):
    return PaymentProvider.objects.for_tenant(tenant)


def cash_payment_transactions_for_session(session):
    """Every SUCCESSFUL cash PAYMENT transaction whose originating
    SalesOrder came from a POSCart in this session — the real,
    non-approximated replacement for Phase 13's own
    `calculate_expected_cash()` cash-sales figure (spec section 47)."""
    from apps.pos.models import POSCart

    sales_order_ids = POSCart.objects.filter(session=session, sales_order__isnull=False).values_list("sales_order_id", flat=True)
    return PaymentTransaction.objects.filter(
        payment__sales_order_id__in=sales_order_ids,
        transaction_type=TransactionType.PAYMENT,
        status=TransactionStatus.SUCCESS,
        payment_method__method_type="cash",
    )


def cash_refund_transactions_for_session(session):
    from apps.pos.models import POSCart

    sales_order_ids = POSCart.objects.filter(session=session, sales_order__isnull=False).values_list("sales_order_id", flat=True)
    return PaymentTransaction.objects.filter(
        payment__sales_order_id__in=sales_order_ids,
        transaction_type=TransactionType.REFUND,
        status=TransactionStatus.SUCCESS,
        payment_method__method_type="cash",
    )

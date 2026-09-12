"""
Payment reports (Phase 21 spec sections 61-62). Source of truth: Phase
14's own `PaymentTransaction`. "Net Amount" = successful PAYMENTs minus
successful REFUNDs — never a duplicated settlement calculation.
"""

from decimal import Decimal

from django.db.models import Count, Q, Sum

from apps.payments.models import PaymentTransaction, TransactionStatus, TransactionType

from .sales import sales_summary


def payment_report(*, tenant, period):
    successful = PaymentTransaction.objects.filter(tenant=tenant, status=TransactionStatus.SUCCESS, initiated_at__gte=period.start_at, initiated_at__lt=period.end_at)
    rows = list(
        successful.values("payment_method__public_id", "payment_method__name", "transaction_type")
        .annotate(amount=Sum("amount"), transactions=Count("id"))
    )

    by_method = {}
    for row in rows:
        key = row["payment_method__public_id"]
        entry = by_method.setdefault(key, {
            "payment_method_id": key, "payment_method_name": row["payment_method__name"],
            "transactions": 0, "amount": Decimal("0"), "refunds": Decimal("0"),
        })
        entry["transactions"] += row["transactions"]
        if row["transaction_type"] == TransactionType.REFUND:
            entry["refunds"] += row["amount"] or Decimal("0")
        else:
            entry["amount"] += row["amount"] or Decimal("0")

    results = []
    for entry in by_method.values():
        entry["net_amount"] = entry["amount"] - entry["refunds"]
        results.append(entry)
    return sorted(results, key=lambda r: r["amount"], reverse=True)


def payment_reconciliation_report(*, tenant, period):
    """Spec section 62 — a read-only comparison, never a correction.
    `sales_total` is Sales' own `final_sales` (Phase 12 net of returns/
    discounts); `payment_total`/`refund_total` come straight from Phase
    14. A nonzero `difference` FLAGS a discrepancy for a human to
    investigate — this report never writes anything back."""
    sales_total = sales_summary(tenant=tenant, period=period)["final_sales"]

    totals = PaymentTransaction.objects.filter(tenant=tenant, status=TransactionStatus.SUCCESS, initiated_at__gte=period.start_at, initiated_at__lt=period.end_at).aggregate(
        payment_total=Sum("amount", filter=Q(transaction_type=TransactionType.PAYMENT)),
        refund_total=Sum("amount", filter=Q(transaction_type=TransactionType.REFUND)),
    )
    payment_total = totals["payment_total"] or Decimal("0")
    refund_total = totals["refund_total"] or Decimal("0")
    expected_net = sales_total
    actual_net = payment_total - refund_total

    return {
        "period": {"from": period.start_date, "to": period.end_date},
        "sales_total": sales_total, "payment_total": payment_total, "refund_total": refund_total,
        "expected_net": expected_net, "actual_net": actual_net,
        "difference": actual_net - expected_net,
        "has_discrepancy": actual_net != expected_net,
    }

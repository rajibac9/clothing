"""
The main business dashboard (Phase 21 spec sections 6, 72, 88, 91).
Composes today/month figures from the SAME selectors every other report
uses — never a competing calculation — and does NOT eagerly load every
report this app has (spec section 6: "Do not load every report at
once"): it calls only the handful of aggregate queries the dashboard
card layout actually needs.

`include_advanced` gates the PROFIT-sensitive section (gross profit,
margin, outstanding receivables/payables) — the view passes this only
when the requester also holds `reports.advanced.view` (spec section 68 —
a Cashier must not automatically see profit/full accounting), mirroring
`products.product_cost.view`'s own "separate sensitive sub-resource"
precedent from Phase 06.
"""

from decimal import Decimal

from .customers import customer_dashboard
from .expenses import expense_summary
from .inventory import inventory_dashboard
from .returns import returns_summary
from .sales import sales_summary
from ..dates import calculate_growth, resolve_period


def _insights(today_sales, month_sales, month_growth, inventory):
    """Spec section 91 — a small, deterministic set of plain-language
    facts, never a subjective/predictive claim (spec section 92)."""
    insights = []
    if month_growth is not None:
        direction = "increased" if month_growth >= 0 else "decreased"
        insights.append(f"Sales {direction} {abs(month_growth)}% compared with the previous period.")
    if inventory["out_of_stock_items"] > 0:
        insights.append(f"{inventory['out_of_stock_items']} product(s) are out of stock.")
    if inventory["low_stock_items"] > 0:
        insights.append(f"{inventory['low_stock_items']} product(s) are at or below their reorder level.")
    return insights


def business_dashboard(*, tenant, business, include_advanced=False):
    today_period = resolve_period(tenant=tenant, preset="today")
    month_period = resolve_period(tenant=tenant, preset="this_month")
    previous_month = month_period.previous()

    today_sales = sales_summary(tenant=tenant, period=today_period)
    today_returns = returns_summary(tenant=tenant, period=today_period)
    today_expenses = expense_summary(tenant=tenant, period=today_period)

    month_sales = sales_summary(tenant=tenant, period=month_period)
    prev_month_sales = sales_summary(tenant=tenant, period=previous_month)
    month_expenses = expense_summary(tenant=tenant, period=month_period)

    customers = customer_dashboard(tenant=tenant, period=month_period)
    inventory = inventory_dashboard(tenant=tenant)

    top_products_rows = []
    top_categories_rows = []
    top_brands_rows = []
    best_branch = None
    if month_sales["total_orders"] > 0:
        from .branches import branch_performance
        from .products import brand_report, category_report, top_products

        top_products_rows = top_products(tenant=tenant, period=month_period, limit=5)
        top_categories_rows = category_report(tenant=tenant, period=month_period)[:5]
        top_brands_rows = brand_report(tenant=tenant, period=month_period)[:5]
        branches = branch_performance(tenant=tenant, period=month_period)
        if branches:
            best_branch = max(branches, key=lambda r: r["sales"])

    month_growth = calculate_growth(month_sales["net_sales"], prev_month_sales["net_sales"])

    payload = {
        "period": {"from": month_period.start_date, "to": month_period.end_date},
        "today": {
            "sales": today_sales["net_sales"], "orders": today_sales["total_orders"],
            "returns": today_returns["returned_value"], "expenses": today_expenses["total_expenses"],
        },
        "monthly": {
            "sales": month_sales["net_sales"], "expenses": month_expenses["total_expenses"],
            "growth_percent": month_growth,
        },
        "customers": {"total": customers["total_customers"], "new": customers["new_customers"]},
        "inventory": {
            "inventory_value": inventory["inventory_value"], "low_stock": inventory["low_stock_items"],
            "out_of_stock": inventory["out_of_stock_items"],
        },
        "top_products": top_products_rows,
        "top_categories": top_categories_rows,
        "top_brands": top_brands_rows,
        "best_branch": best_branch,
        "insights": _insights(today_sales, month_sales, month_growth, inventory),
    }

    if include_advanced:
        from .financial import accounts_payable_report, accounts_receivable_report

        ar = accounts_receivable_report(tenant=tenant)
        ap = accounts_payable_report(tenant=tenant)
        payload["today"]["profit"] = today_sales["gross_profit"]
        payload["monthly"]["profit"] = month_sales["gross_profit"]
        payload["monthly"]["margin_percent"] = month_sales["margin_percent"]
        payload["receivables_payables"] = {
            "outstanding_receivables": sum((r["outstanding"] for r in ar.get("rows", [])), Decimal("0")) if ar["available"] else None,
            "outstanding_payables": sum((r["outstanding"] for r in ap.get("rows", [])), Decimal("0")) if ap["available"] else None,
        }

    return payload


def recent_activity(*, tenant, limit=10):
    """Spec section 90 — a small, capped, read-only feed."""
    from apps.expenses.models import Expense
    from apps.payments.models import PaymentTransaction, TransactionStatus
    from apps.purchasing.models import PurchaseOrder
    from apps.returns.models import ReturnStatus, SalesReturn
    from apps.sales.models import SalesOrder

    return {
        "recent_sales": list(
            SalesOrder.objects.filter(tenant=tenant, status__in=["confirmed", "processing", "partially_fulfilled", "fulfilled", "closed"])
            .order_by("-created_at")[:limit].values("public_id", "order_number", "total_amount", "created_at")
        ),
        "recent_returns": list(
            SalesReturn.objects.filter(tenant=tenant, status=ReturnStatus.COMPLETED).order_by("-completed_at")[:limit].values("public_id", "return_number", "total_refund_amount", "completed_at")
        ),
        "recent_purchases": list(
            PurchaseOrder.objects.filter(tenant=tenant).exclude(status="draft").order_by("-created_at")[:limit].values("public_id", "po_number", "total_amount", "created_at")
        ),
        "recent_payments": list(
            PaymentTransaction.objects.filter(tenant=tenant, status=TransactionStatus.SUCCESS).order_by("-initiated_at")[:limit].values("public_id", "transaction_number", "amount", "initiated_at")
        ),
        "recent_expenses": list(
            Expense.objects.filter(business__tenant=tenant, status="paid").order_by("-paid_at")[:limit].values("public_id", "expense_number", "total_amount", "paid_at")
        ),
    }

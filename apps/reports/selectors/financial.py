"""
Financial reports (Phase 21 spec sections 47-52, 63, 86-87) — THIN
wrappers over `apps.accounting.services.reports`/`ar_ap`, Phase 17's own
official financial source of truth. Nothing here recomputes a P&L,
Balance Sheet, or account balance independently — every number returned
is exactly what Phase 17 itself would show.

CASH FLOW (spec section 49): Phase 17 has no cash-flow report at all —
checked before writing this. Rather than inventing a simplified
calculation this project's own accounting module doesn't support, this
selector is deliberately NOT implemented; the view returns a clear
"not available" response (spec section 87's own explicit permission).

AR/AP AGING (spec sections 50-52): this ERP has no invoice/bill model
with due dates anywhere (`apps.accounting.services.ar_ap`'s own
docstring: "there is no invoice engine anywhere in this ERP yet") — so
"Days Overdue"/aging buckets literally cannot be computed. What IS
returned is the real, official outstanding balance per customer/supplier
from the posted ledger; the missing due-date columns are omitted, not
guessed at.

TAX REPORT (spec section 63): this project has never built a tax-rate
engine (every phase's spec explicitly forbids one) — `SalesOrder`/
`SalesOrderLine` track a single `tax_amount`, never a rate. "Tax by
rate" is therefore not available; taxable sales and tax collected ARE
available and returned.
"""

from decimal import Decimal

from django.db.models import Sum

from apps.accounting.models import AccountingAccountMapping, AccountMappingType, JournalEntryStatus
from apps.accounting.services.ar_ap import customer_receivable_balance, supplier_payable_balance
from apps.accounting.services.reports import balance_sheet, profit_and_loss, trial_balance

LEDGER_STATUSES = JournalEntryStatus.ledger_statuses()


def _serialize_account_row(row):
    """`apps.accounting.services.reports` returns raw `Account` model
    instances in its row dicts (fine for a Python-to-Python caller, the
    only kind Phase 17 itself ever had) — this app's own API boundary
    needs a JSON-safe shape, so the account is expanded to its public
    id/code/name here, once, rather than every view re-doing it."""
    row = dict(row)
    account = row.pop("account")
    row["account_id"] = account.public_id
    row["account_code"] = account.code
    row["account_name"] = account.name
    return row


def profit_and_loss_report(*, tenant, business, period):
    result = profit_and_loss(tenant=tenant, business=business, date_from=period.start_date, date_to=period.end_date)
    result["revenue_rows"] = [_serialize_account_row(r) for r in result["revenue_rows"]]
    result["expense_rows"] = [_serialize_account_row(r) for r in result["expense_rows"]]
    return result


def balance_sheet_report(*, business, period):
    from apps.accounting.models import FiscalYear

    current_fiscal_year = FiscalYear.objects.filter(business=business, is_current=True).first()
    result = balance_sheet(business=business, as_of_date=period.end_date, current_fiscal_year=current_fiscal_year)
    for key in ("asset_rows", "liability_rows", "equity_rows"):
        result[key] = [_serialize_account_row(r) for r in result[key]]
    return result


def trial_balance_report(*, business, period):
    result = trial_balance(business=business, as_of_date=period.end_date)
    result["rows"] = [{k: v for k, v in row.items() if k != "account"} for row in result["rows"]]
    return result


def cash_flow_report():
    return {
        "available": False,
        "reason": "Phase 17's accounting module does not yet include a cash-flow report — this project never "
        "invents a simplified calculation the official accounting source doesn't itself support (spec section 49).",
    }


def accounts_receivable_report(*, tenant):
    from apps.customers.models import Customer

    mapping = AccountingAccountMapping.objects.filter(tenant=tenant, mapping_type=AccountMappingType.ACCOUNTS_RECEIVABLE, is_active=True).first()
    if mapping is None:
        return {"available": False, "reason": "No ACCOUNTS_RECEIVABLE account mapping is configured for this tenant.", "rows": []}

    customer_ids = mapping.account.journal_lines.filter(journal_entry__status__in=LEDGER_STATUSES, customer__isnull=False).values_list("customer_id", flat=True).distinct()
    rows = []
    for customer in Customer.objects.filter(id__in=customer_ids):
        balance = customer_receivable_balance(tenant=tenant, customer=customer)
        if balance != 0:
            rows.append({"customer_id": customer.public_id, "customer_name": customer.display_name, "outstanding": balance})
    return {"available": True, "rows": sorted(rows, key=lambda r: r["outstanding"], reverse=True), "note": "No invoice/due-date model exists in this ERP — days-overdue aging is not available."}


def accounts_payable_report(*, tenant):
    from apps.suppliers.models import Supplier

    mapping = AccountingAccountMapping.objects.filter(tenant=tenant, mapping_type=AccountMappingType.ACCOUNTS_PAYABLE, is_active=True).first()
    if mapping is None:
        return {"available": False, "reason": "No ACCOUNTS_PAYABLE account mapping is configured for this tenant.", "rows": []}

    supplier_ids = mapping.account.journal_lines.filter(journal_entry__status__in=LEDGER_STATUSES, supplier__isnull=False).values_list("supplier_id", flat=True).distinct()
    rows = []
    for supplier in Supplier.objects.filter(id__in=supplier_ids):
        balance = supplier_payable_balance(tenant=tenant, supplier=supplier)
        if balance != 0:
            rows.append({"supplier_id": supplier.public_id, "supplier_name": supplier.name, "outstanding": balance})
    return {"available": True, "rows": sorted(rows, key=lambda r: r["outstanding"], reverse=True), "note": "No invoice/due-date model exists in this ERP — days-overdue aging is not available."}


def tax_report(*, tenant, period):
    from .sales import _base_lines, _base_orders

    orders = _base_orders(tenant, period)
    lines = _base_lines(tenant, period)
    line_tax = lines.aggregate(t=Sum("tax_amount"))["t"] or Decimal("0")
    header_tax = orders.aggregate(t=Sum("tax_amount"))["t"] or Decimal("0")
    taxable_sales = orders.aggregate(s=Sum("total_amount"))["s"] or Decimal("0")
    return {
        "period": {"from": period.start_date, "to": period.end_date},
        "taxable_sales": taxable_sales,
        "tax_collected": line_tax + header_tax,
        "tax_by_rate": None,
        "note": "This project tracks a single tax_amount per line/order, never a tax rate — 'tax by rate' is not available.",
    }

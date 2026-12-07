"""
Accounts Receivable / Accounts Payable FOUNDATION (Phase 17 spec
sections 31-32).

NO NEW AR/AP LEDGER MODEL (a deliberate, documented scope decision):
there is no invoice engine anywhere in this ERP yet (`SalesOrder` is
not an invoice), and the spec's own instruction is explicit — "Do NOT
implement a full invoice engine if invoices are not yet part of the
ERP architecture... Use accounting journals as the financial source of
truth." A per-customer/per-supplier balance is therefore just a FILTERED
`JournalEntryLine` query against the tenant's own `ACCOUNTS_RECEIVABLE`/
`ACCOUNTS_PAYABLE` mapped account, using the `customer`/`supplier`
dimension columns `JournalEntryLine` already has (spec section 33) —
exactly the same "query the ledger, don't duplicate it" principle
`services/reports.py` already applies to the General Ledger itself.
"""

from decimal import Decimal

from django.db.models import Sum

from ..models import AccountingAccountMapping, AccountMappingType, JournalEntryStatus

LEDGER_STATUSES = JournalEntryStatus.ledger_statuses()


def _mapped_account(tenant, mapping_type):
    mapping = AccountingAccountMapping.objects.filter(tenant=tenant, mapping_type=mapping_type, is_active=True).first()
    return mapping.account if mapping else None


def customer_receivable_balance(*, tenant, customer):
    """Net Accounts Receivable balance for one customer — positive means
    the customer still owes the business; negative means a credit is
    due back to them (e.g. an unrefunded return)."""
    account = _mapped_account(tenant, AccountMappingType.ACCOUNTS_RECEIVABLE)
    if account is None:
        return Decimal("0")
    totals = account.journal_lines.filter(
        journal_entry__status__in=LEDGER_STATUSES, customer=customer
    ).aggregate(debit=Sum("debit"), credit=Sum("credit"))
    return (totals["debit"] or Decimal("0")) - (totals["credit"] or Decimal("0"))


def supplier_payable_balance(*, tenant, supplier):
    """Net Accounts Payable balance owed to one supplier."""
    account = _mapped_account(tenant, AccountMappingType.ACCOUNTS_PAYABLE)
    if account is None:
        return Decimal("0")
    totals = account.journal_lines.filter(
        journal_entry__status__in=LEDGER_STATUSES, supplier=supplier
    ).aggregate(debit=Sum("debit"), credit=Sum("credit"))
    return (totals["credit"] or Decimal("0")) - (totals["debit"] or Decimal("0"))

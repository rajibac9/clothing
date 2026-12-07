"""
Financial reports (Phase 17 spec sections 27-30, 46) — all built as
QUERY services directly over `JournalEntryLine`, never a duplicated
ledger table (spec section 27's own explicit instruction). Every
report here only ever counts lines whose journal is in
`JournalEntryStatus.ledger_statuses()` (POSTED or REVERSED, never
DRAFT) — see that enum's own docstring for why a REVERSED original's
lines stay counted rather than being excluded.
"""

from decimal import Decimal

from django.db.models import Sum

from ..models import Account, AccountingAccountMapping, AccountMappingType, AccountType, JournalEntryLine, JournalEntryStatus

LEDGER_STATUSES = JournalEntryStatus.ledger_statuses()


def _lines_for_account(account, *, date_from=None, date_to=None):
    qs = JournalEntryLine.objects.filter(account=account, journal_entry__status__in=LEDGER_STATUSES)
    if date_from is not None:
        qs = qs.filter(journal_entry__entry_date__gte=date_from)
    if date_to is not None:
        qs = qs.filter(journal_entry__entry_date__lte=date_to)
    return qs


def general_ledger(*, account, date_from=None, date_to=None):
    """Opening balance (everything before `date_from`), each line with
    a running balance, and a closing balance — spec section 27's own
    required shape."""
    opening_totals = _lines_for_account(account, date_to=date_from).exclude(journal_entry__entry_date=date_from).aggregate(
        debit=Sum("debit"), credit=Sum("credit")
    ) if date_from else {"debit": Decimal("0"), "credit": Decimal("0")}
    opening_debit = opening_totals["debit"] or Decimal("0")
    opening_credit = opening_totals["credit"] or Decimal("0")
    opening_balance = (opening_debit - opening_credit) if account.normal_balance == "debit" else (opening_credit - opening_debit)

    lines = list(
        _lines_for_account(account, date_from=date_from, date_to=date_to)
        .select_related("journal_entry")
        .order_by("journal_entry__entry_date", "journal_entry__created_at", "id")
    )

    running = opening_balance
    rows = []
    for line in lines:
        delta = (line.debit - line.credit) if account.normal_balance == "debit" else (line.credit - line.debit)
        running += delta
        rows.append({
            "journal_entry_id": line.journal_entry.public_id,
            "journal_number": line.journal_entry.journal_number,
            "entry_date": line.journal_entry.entry_date,
            "description": line.description or line.journal_entry.description,
            "debit": line.debit,
            "credit": line.credit,
            "running_balance": running,
        })

    total_debit = sum((line.debit for line in lines), Decimal("0"))
    total_credit = sum((line.credit for line in lines), Decimal("0"))
    return {
        "account": account,
        "opening_balance": opening_balance,
        "closing_balance": running,
        "total_debit": total_debit,
        "total_credit": total_credit,
        "lines": rows,
    }


def trial_balance(*, business, as_of_date=None):
    """Spec section 28 — one row per account with any activity, debit
    total, credit total, and the NET debit-or-credit balance. Total
    debit balances must equal total credit balances (asserted by every
    test, never merely hoped for)."""
    accounts = Account.objects.filter(business=business).order_by("code")
    rows = []
    total_debit_balance = Decimal("0")
    total_credit_balance = Decimal("0")

    for account in accounts:
        totals = _lines_for_account(account, date_to=as_of_date).aggregate(debit=Sum("debit"), credit=Sum("credit"))
        debit_total = totals["debit"] or Decimal("0")
        credit_total = totals["credit"] or Decimal("0")
        if debit_total == 0 and credit_total == 0:
            continue
        net = debit_total - credit_total
        debit_balance = net if net > 0 else Decimal("0")
        credit_balance = -net if net < 0 else Decimal("0")
        total_debit_balance += debit_balance
        total_credit_balance += credit_balance
        rows.append({
            "account": account, "account_code": account.code, "account_name": account.name,
            "debit_total": debit_total, "credit_total": credit_total,
            "debit_balance": debit_balance, "credit_balance": credit_balance,
        })

    return {
        "as_of_date": as_of_date,
        "rows": rows,
        "total_debit_balance": total_debit_balance,
        "total_credit_balance": total_credit_balance,
        "is_balanced": total_debit_balance == total_credit_balance,
    }


def _account_net_balance(account, *, date_from=None, date_to=None):
    totals = _lines_for_account(account, date_from=date_from, date_to=date_to).aggregate(debit=Sum("debit"), credit=Sum("credit"))
    debit_total = totals["debit"] or Decimal("0")
    credit_total = totals["credit"] or Decimal("0")
    return (debit_total - credit_total) if account.normal_balance == "debit" else (credit_total - debit_total)


def profit_and_loss(*, tenant, business, date_from, date_to):
    """Spec section 29. COGS is identified via the tenant's own
    `AccountMappingType.COGS` account mapping — never a hard-coded
    account code or category — so "Gross Profit" only exists as a line
    when a COGS mapping is actually configured."""
    cogs_mapping = AccountingAccountMapping.objects.filter(tenant=tenant, mapping_type=AccountMappingType.COGS, is_active=True).first()
    cogs_account_id = cogs_mapping.account_id if cogs_mapping else None

    revenue_accounts = Account.objects.filter(business=business, account_type=AccountType.REVENUE)
    expense_accounts = Account.objects.filter(business=business, account_type=AccountType.EXPENSE)

    revenue_rows = [
        {"account": a, "amount": _account_net_balance(a, date_from=date_from, date_to=date_to)} for a in revenue_accounts
    ]
    total_revenue = sum((r["amount"] for r in revenue_rows), Decimal("0"))

    cogs_amount = Decimal("0")
    expense_rows = []
    for account in expense_accounts:
        amount = _account_net_balance(account, date_from=date_from, date_to=date_to)
        if account.pk == cogs_account_id:
            cogs_amount = amount
        else:
            expense_rows.append({"account": account, "amount": amount})

    total_operating_expenses = sum((r["amount"] for r in expense_rows), Decimal("0"))
    gross_profit = total_revenue - cogs_amount
    net_profit = gross_profit - total_operating_expenses

    return {
        "date_from": date_from, "date_to": date_to,
        "revenue_rows": revenue_rows, "total_revenue": total_revenue,
        "cogs_amount": cogs_amount,
        "gross_profit": gross_profit,
        "expense_rows": expense_rows, "total_operating_expenses": total_operating_expenses,
        "net_profit": net_profit,
    }


def balance_sheet(*, business, as_of_date=None, current_fiscal_year=None):
    """Spec section 30. `Assets = Liabilities + Equity` is enforced by
    adding CURRENT-PERIOD net income (Revenue - Expenses since the
    current fiscal year's own start date) as a computed
    "Current Year Earnings" equity line — see this module's own
    docstring and `services/fiscal_years.py:close_fiscal_year()`'s for
    why no automatic year-end closing journal exists yet: without this
    computed line, retained profit would sit "missing" from Equity
    until a future phase adds real closing entries."""
    asset_accounts = Account.objects.filter(business=business, account_type=AccountType.ASSET)
    liability_accounts = Account.objects.filter(business=business, account_type=AccountType.LIABILITY)
    equity_accounts = Account.objects.filter(business=business, account_type=AccountType.EQUITY)

    asset_rows = [{"account": a, "amount": _account_net_balance(a, date_to=as_of_date)} for a in asset_accounts]
    liability_rows = [{"account": a, "amount": _account_net_balance(a, date_to=as_of_date)} for a in liability_accounts]
    equity_rows = [{"account": a, "amount": _account_net_balance(a, date_to=as_of_date)} for a in equity_accounts]

    total_assets = sum((r["amount"] for r in asset_rows), Decimal("0"))
    total_liabilities = sum((r["amount"] for r in liability_rows), Decimal("0"))
    total_equity_accounts = sum((r["amount"] for r in equity_rows), Decimal("0"))

    current_year_earnings = Decimal("0")
    if current_fiscal_year is not None:
        revenue_total = sum(
            (_account_net_balance(a, date_from=current_fiscal_year.start_date, date_to=as_of_date)
             for a in Account.objects.filter(business=business, account_type=AccountType.REVENUE)),
            Decimal("0"),
        )
        expense_total = sum(
            (_account_net_balance(a, date_from=current_fiscal_year.start_date, date_to=as_of_date)
             for a in Account.objects.filter(business=business, account_type=AccountType.EXPENSE)),
            Decimal("0"),
        )
        current_year_earnings = revenue_total - expense_total

    total_equity = total_equity_accounts + current_year_earnings

    return {
        "as_of_date": as_of_date,
        "asset_rows": asset_rows, "total_assets": total_assets,
        "liability_rows": liability_rows, "total_liabilities": total_liabilities,
        "equity_rows": equity_rows, "current_year_earnings": current_year_earnings, "total_equity": total_equity,
        "is_balanced": total_assets == (total_liabilities + total_equity),
    }

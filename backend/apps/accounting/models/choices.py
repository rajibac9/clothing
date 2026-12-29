from django.db import models


class AccountType(models.TextChoices):
    ASSET = "asset", "Asset"
    LIABILITY = "liability", "Liability"
    EQUITY = "equity", "Equity"
    REVENUE = "revenue", "Revenue"
    EXPENSE = "expense", "Expense"


class NormalBalance(models.TextChoices):
    DEBIT = "debit", "Debit"
    CREDIT = "credit", "Credit"


# Spec section 7 — derived automatically from AccountType, never
# client-settable (see services/accounts.py:_normal_balance_for_type()).
NORMAL_BALANCE_BY_ACCOUNT_TYPE = {
    AccountType.ASSET: NormalBalance.DEBIT,
    AccountType.EXPENSE: NormalBalance.DEBIT,
    AccountType.LIABILITY: NormalBalance.CREDIT,
    AccountType.EQUITY: NormalBalance.CREDIT,
    AccountType.REVENUE: NormalBalance.CREDIT,
}


class FiscalYearStatus(models.TextChoices):
    OPEN = "open", "Open"
    CLOSED = "closed", "Closed"


class AccountingPeriodStatus(models.TextChoices):
    OPEN = "open", "Open"
    CLOSED = "closed", "Closed"


class JournalEntryStatus(models.TextChoices):
    """
    DRAFT -> POSTED -> REVERSED. REVERSED does NOT mean "excluded from
    the ledger" — see `services/ledger.py`'s own module docstring for
    why both a REVERSED original and its reversal's own POSTED lines
    must both stay counted (excluding one while keeping the other would
    asymmetrically corrupt the ledger). REVERSED means "posted, and
    since corrected by a reversal" — a purely informational flag, not a
    ledger-exclusion signal.
    """

    DRAFT = "draft", "Draft"
    POSTED = "posted", "Posted"
    REVERSED = "reversed", "Reversed"

    @classmethod
    def ledger_statuses(cls):
        """Statuses whose lines are counted in the General Ledger /
        Trial Balance / financial reports — everything except DRAFT."""
        return {cls.POSTED, cls.REVERSED}


class JournalSourceType(models.TextChoices):
    SALE = "sale", "Sale"
    PAYMENT = "payment", "Payment"
    PURCHASE = "purchase", "Purchase"
    EXPENSE = "expense", "Expense"
    RETURN = "return", "Return"
    REFUND = "refund", "Refund"
    MANUAL = "manual", "Manual"
    OPENING_BALANCE = "opening_balance", "Opening Balance"
    OTHER = "other", "Other"


class AccountMappingType(models.TextChoices):
    SALES_REVENUE = "sales_revenue", "Sales Revenue"
    COGS = "cogs", "Cost of Goods Sold"
    INVENTORY = "inventory", "Inventory"
    CASH = "cash", "Cash"
    BANK = "bank", "Bank"
    COURIER_CASH = "courier_cash", "Cash With the Courier"  # optional: without it, that cash counts as bank
    ACCOUNTS_RECEIVABLE = "accounts_receivable", "Accounts Receivable"
    ACCOUNTS_PAYABLE = "accounts_payable", "Accounts Payable"
    SALES_RETURNS = "sales_returns", "Sales Returns"
    TAX_PAYABLE = "tax_payable", "Tax Payable"
    EXPENSE_DEFAULT = "expense_default", "Default Expense"
    OTHER = "other", "Other"

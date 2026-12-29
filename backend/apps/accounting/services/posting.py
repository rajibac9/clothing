"""
Automatic accounting posting services (Phase 17 spec sections 18-25).
One function per operational source event — NEVER a duplicate of the
source's own record, always a reference to it via
`(source_type, source_id)`.

IDEMPOTENCY (spec section 41): every function below checks for an
existing journal with the same `(business, source_type, source_id)`
FIRST and returns it unchanged on a repeat call — `create_journal_entry()`
itself already enforces this (see that function's own docstring), so
calling any of these twice for the same source object is always a safe
no-op, never a duplicate journal. This is also exactly what makes the
`post_save` signal wiring in `signals.py` safe to fire unconditionally.

ONLY SUCCESSFUL FINANCIAL EVENTS POST (spec section 21): a failed
`PaymentTransaction`, a `DRAFT` `Expense`, an un-posted
`SalesFulfillment`/`GoodsReceipt` never reach these functions at all —
`signals.py`'s own receivers filter on the terminal status before
calling in; each function below ALSO re-validates its own source's
status directly, so a direct/manual call from a future API or test is
just as safe as the signal path.

COGS IS BEST-EFFORT AND OPTIONAL (spec section 20's own explicit
escape hatch: "If reliable valuation is not yet available, leave COGS
integration behind a clean service boundary and document it"):
`Product.cost_price` (Phase 06) is a LIVE, current field — not a
per-sale historical snapshot, and NOT a FIFO/LIFO/weighted-average
engine (explicitly out of scope, spec section 51). Using it directly at
posting time is a simple, bounded "current recorded cost x quantity"
treatment, never invented valuation logic. If `COGS`/`INVENTORY`
mappings aren't configured yet, or every line's cost is 0, the
COGS/Inventory half of a sale or return posting is silently omitted —
the revenue/AR side still posts correctly on its own.

ONE SHARED CLEARING ACCOUNT FOR BOTH CASH AND CREDIT SALES (a
deliberate, documented simplification): every sale debits
`ACCOUNTS_RECEIVABLE` and every payment credits it back down, whether
the sale was an immediate POS cash sale or a genuine credit sale — a
cash sale's own payment (posted moments later, or atomically via the
same signal cascade) brings that customer's AR straight back to zero.
This avoids needing two different account-selection paths for
"already paid at the point of sale" vs "invoiced now, paid later",
matching spec section 21's own "or, depending on the sale flow: Dr
Cash/Bank, Cr Revenue" alternative treatment's NET effect exactly once
composed with the payment posting, without duplicating any logic for
the two cases.
"""

import logging
from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from apps.businesses.models import BusinessProfile
from apps.payments.models import PaymentMethodType, TransactionStatus, TransactionType

from ..models import AccountingAccountMapping, AccountMappingType, JournalSourceType
from .journal import create_journal_entry, post_journal_entry
from .mappings import get_mapped_account

logger = logging.getLogger("erpfornepal.accounting")

FOUR_PLACES = Decimal("0.0001")
COURIER_METHOD = "COURIER"  # the payment method apps.shipping records riders' cash with


def _round(value):
    return Decimal(value).quantize(FOUR_PLACES, rounding=ROUND_HALF_UP)


def _resolve_business(tenant):
    business = BusinessProfile.objects.filter(tenant=tenant).first()
    if business is None:
        raise ApplicationError("This tenant has no business profile yet — accounting cannot post without one.")
    return business


def _cash_or_bank_mapping(payment_method, tenant=None):
    if payment_method is not None and payment_method.code == COURIER_METHOD and _uses_courier_cash(tenant):
        return AccountMappingType.COURIER_CASH
    if payment_method is not None and payment_method.method_type == PaymentMethodType.CASH:
        return AccountMappingType.CASH
    return AccountMappingType.BANK


def _uses_courier_cash(tenant):
    """Money the courier or the platform still holds has an account of its own
    only where the shop's accountant made one."""
    return AccountingAccountMapping.objects.filter(tenant=tenant, mapping_type=AccountMappingType.COURIER_CASH, is_active=True).exists()


def _existing_entry(business, source_type, source_id):
    from ..models import JournalEntry

    return JournalEntry.objects.filter(business=business, source_type=source_type, source_id=source_id).first()


def _cogs_lines(*, tenant, fulfillment_lines_with_qty):
    """Best-effort Dr COGS / Cr Inventory lines for a set of (product,
    quantity) pairs — returns [] if mappings aren't configured or every
    line's cost basis is zero (see this module's own docstring)."""
    total_cost = Decimal("0")
    for product, quantity in fulfillment_lines_with_qty:
        cost_price = product.cost_price or Decimal("0")
        total_cost += _round(cost_price * Decimal(quantity))
    if total_cost <= 0:
        return []
    try:
        cogs_account = get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.COGS)
        inventory_account = get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.INVENTORY)
    except ApplicationError:
        logger.info("accounting.cogs_posting_skipped", extra={"reason": "COGS/INVENTORY mapping not configured"})
        return []
    return [
        {"account": cogs_account, "debit": total_cost, "description": "Cost of goods sold"},
        {"account": inventory_account, "credit": total_cost, "description": "Inventory reduction"},
    ]


@transaction.atomic
def post_sale_to_accounting(sales_fulfillment):
    """Dr Accounts Receivable / Cr Sales Revenue for the portion of the
    order this fulfillment actually delivered — plus a best-effort Dr
    COGS / Cr Inventory pair. Source: one JournalEntry per
    SalesFulfillment (spec's own SALE source type)."""
    if sales_fulfillment.status != "posted":
        raise ApplicationError("Only a POSTED sales fulfillment can be posted to accounting.")

    business = sales_fulfillment.warehouse.business
    tenant = business.tenant
    source_id = str(sales_fulfillment.pk)
    existing = _existing_entry(business, JournalSourceType.SALE, source_id)
    if existing is not None:
        return existing

    fulfillment_lines = list(sales_fulfillment.lines.select_related("sales_order_line__product"))
    revenue_total = Decimal("0")
    cogs_inputs = []
    for line in fulfillment_lines:
        so_line = line.sales_order_line
        if so_line.quantity > 0:
            revenue_total += _round(so_line.line_total * (line.quantity / so_line.quantity))
        cogs_inputs.append((so_line.product, line.quantity))

    if revenue_total <= 0:
        raise ApplicationError("This fulfillment has no revenue amount to post.")

    sales_order = sales_fulfillment.sales_order
    # Delivery, header discount and other charges are in what the customer pays,
    # so they are in what the customer owes: each fulfillment carries its share.
    if sales_order.subtotal > 0:
        revenue_total += _round((sales_order.total_amount - sales_order.subtotal) * revenue_total / sales_order.subtotal)
    ar_account = get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.ACCOUNTS_RECEIVABLE)
    revenue_account = get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.SALES_REVENUE)

    lines = [
        {"account": ar_account, "debit": revenue_total, "customer": sales_order.customer, "description": f"Sale {sales_order.order_number}"},
        {"account": revenue_account, "credit": revenue_total, "customer": sales_order.customer, "description": f"Sale {sales_order.order_number}"},
    ]
    lines.extend(_cogs_lines(tenant=tenant, fulfillment_lines_with_qty=cogs_inputs))

    entry_date = sales_fulfillment.fulfilled_at.date() if sales_fulfillment.fulfilled_at else sales_fulfillment.created_at.date()
    entry = create_journal_entry(
        tenant=tenant, business=business, entry_date=entry_date, description=f"Sale {sales_order.order_number}",
        reference=sales_order.order_number, source_type=JournalSourceType.SALE, source_id=source_id, lines=lines,
    )
    return post_journal_entry(journal_entry=entry)


@transaction.atomic
def post_payment_to_accounting(payment_transaction):
    """Dr Cash/Bank / Cr Accounts Receivable for one successful PAYMENT
    transaction (spec section 21). Source: one JournalEntry per
    PaymentTransaction."""
    if payment_transaction.status != TransactionStatus.SUCCESS or payment_transaction.transaction_type != TransactionType.PAYMENT:
        raise ApplicationError("Only a successful PAYMENT transaction can be posted to accounting.")

    tenant = payment_transaction.tenant
    business = _resolve_business(tenant)
    source_id = str(payment_transaction.pk)
    existing = _existing_entry(business, JournalSourceType.PAYMENT, source_id)
    if existing is not None:
        return existing

    sales_order = payment_transaction.payment.sales_order
    cash_or_bank = get_mapped_account(tenant=tenant, mapping_type=_cash_or_bank_mapping(payment_transaction.payment_method, tenant))
    ar_account = get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.ACCOUNTS_RECEIVABLE)

    lines = [
        {"account": cash_or_bank, "debit": payment_transaction.amount, "customer": sales_order.customer, "description": f"Payment {payment_transaction.transaction_number}"},
        {"account": ar_account, "credit": payment_transaction.amount, "customer": sales_order.customer, "description": f"Payment {payment_transaction.transaction_number}"},
    ]

    entry_date = payment_transaction.completed_at.date() if payment_transaction.completed_at else payment_transaction.initiated_at.date()
    entry = create_journal_entry(
        tenant=tenant, business=business, entry_date=entry_date, description=f"Payment {payment_transaction.transaction_number}",
        reference=sales_order.order_number, source_type=JournalSourceType.PAYMENT, source_id=source_id, lines=lines,
    )
    return post_journal_entry(journal_entry=entry)


@transaction.atomic
def post_refund_to_accounting(payment_transaction):
    """Dr Accounts Receivable / Cr Cash/Bank for one successful REFUND
    transaction (spec section 25) — settles back down the receivable
    `post_return_to_accounting()` put into a credit balance."""
    if payment_transaction.status != TransactionStatus.SUCCESS or payment_transaction.transaction_type != TransactionType.REFUND:
        raise ApplicationError("Only a successful REFUND transaction can be posted to accounting.")

    tenant = payment_transaction.tenant
    business = _resolve_business(tenant)
    source_id = str(payment_transaction.pk)
    existing = _existing_entry(business, JournalSourceType.REFUND, source_id)
    if existing is not None:
        return existing

    sales_order = payment_transaction.payment.sales_order
    cash_or_bank = get_mapped_account(tenant=tenant, mapping_type=_cash_or_bank_mapping(payment_transaction.payment_method, tenant))
    ar_account = get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.ACCOUNTS_RECEIVABLE)

    lines = [
        {"account": ar_account, "debit": payment_transaction.amount, "customer": sales_order.customer, "description": f"Refund {payment_transaction.transaction_number}"},
        {"account": cash_or_bank, "credit": payment_transaction.amount, "customer": sales_order.customer, "description": f"Refund {payment_transaction.transaction_number}"},
    ]

    entry_date = payment_transaction.completed_at.date() if payment_transaction.completed_at else payment_transaction.initiated_at.date()
    entry = create_journal_entry(
        tenant=tenant, business=business, entry_date=entry_date, description=f"Refund {payment_transaction.transaction_number}",
        reference=sales_order.order_number, source_type=JournalSourceType.REFUND, source_id=source_id, lines=lines,
    )
    return post_journal_entry(journal_entry=entry)


@transaction.atomic
def post_expense_to_accounting(expense):
    """Dr Expense / Cr Cash-or-Bank for one PAID Expense (spec section
    22). Source: one JournalEntry per Expense. The debit account is a
    single `EXPENSE_DEFAULT` mapping for ALL categories (a deliberate,
    bounded scope decision — a future refinement could add a
    per-ExpenseCategory account field without touching this function's
    own shape)."""
    if expense.status != "paid":
        raise ApplicationError("Only a PAID expense can be posted to accounting.")

    business = expense.business
    tenant = business.tenant
    source_id = str(expense.pk)
    existing = _existing_entry(business, JournalSourceType.EXPENSE, source_id)
    if existing is not None:
        return existing

    expense_account = get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.EXPENSE_DEFAULT)
    cash_or_bank = get_mapped_account(tenant=tenant, mapping_type=_cash_or_bank_mapping(expense.payment_method, tenant))

    lines = [
        {"account": expense_account, "debit": expense.total_amount, "branch": expense.branch, "warehouse": expense.warehouse, "supplier": expense.supplier, "description": expense.expense_number},
        {"account": cash_or_bank, "credit": expense.total_amount, "branch": expense.branch, "warehouse": expense.warehouse, "description": expense.expense_number},
    ]

    entry_date = expense.paid_at.date() if expense.paid_at else expense.expense_date
    entry = create_journal_entry(
        tenant=tenant, business=business, entry_date=entry_date, description=f"Expense {expense.expense_number}",
        reference=expense.expense_number, source_type=JournalSourceType.EXPENSE, source_id=source_id, lines=lines,
    )
    return post_journal_entry(journal_entry=entry)


@transaction.atomic
def post_purchase_to_accounting(goods_receipt):
    """Dr Inventory / Cr Accounts Payable for one POSTED GoodsReceipt
    (spec section 23) — booking the payable at RECEIPT time, since this
    project has no separate supplier-invoice step yet (spec's own
    explicit permission: 'create only the clean accounting boundary
    necessary for future AP' when invoice/AP functionality doesn't
    exist). Valued at each line's own `PurchaseOrderLine.unit_cost`
    snapshot (Phase 10) — never a live/current cost."""
    if goods_receipt.status != "posted":
        raise ApplicationError("Only a POSTED goods receipt can be posted to accounting.")

    business = goods_receipt.warehouse.business
    tenant = business.tenant
    source_id = str(goods_receipt.pk)
    existing = _existing_entry(business, JournalSourceType.PURCHASE, source_id)
    if existing is not None:
        return existing

    total_cost = Decimal("0")
    for line in goods_receipt.lines.select_related("purchase_order_line"):
        total_cost += _round(line.quantity * line.purchase_order_line.unit_cost)
    if total_cost <= 0:
        raise ApplicationError("This goods receipt has no cost amount to post.")

    supplier = goods_receipt.purchase_order.supplier
    inventory_account = get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.INVENTORY)
    ap_account = get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.ACCOUNTS_PAYABLE)

    lines = [
        {"account": inventory_account, "debit": total_cost, "supplier": supplier, "warehouse": goods_receipt.warehouse, "description": goods_receipt.receipt_number},
        {"account": ap_account, "credit": total_cost, "supplier": supplier, "warehouse": goods_receipt.warehouse, "description": goods_receipt.receipt_number},
    ]

    entry_date = goods_receipt.posted_at.date() if goods_receipt.posted_at else goods_receipt.receipt_date
    entry = create_journal_entry(
        tenant=tenant, business=business, entry_date=entry_date, description=f"Goods receipt {goods_receipt.receipt_number}",
        reference=goods_receipt.receipt_number, source_type=JournalSourceType.PURCHASE, source_id=source_id, lines=lines,
    )
    return post_journal_entry(journal_entry=entry)


@transaction.atomic
def post_return_to_accounting(sales_return):
    """Dr Sales Returns / Cr Accounts Receivable for one COMPLETED
    SalesReturn (spec section 24) — plus a best-effort Dr Inventory /
    Cr COGS pair for whatever lines were restockable. Pairs with
    `post_refund_to_accounting()` (triggered separately by the actual
    REFUND transaction) to net to the spec's own Example 5 (Dr Sales
    Returns, Cr Cash) once both have posted."""
    if sales_return.status != "completed":
        raise ApplicationError("Only a COMPLETED sales return can be posted to accounting.")

    business = sales_return.warehouse.business
    tenant = business.tenant
    source_id = str(sales_return.pk)
    existing = _existing_entry(business, JournalSourceType.RETURN, source_id)
    if existing is not None:
        return existing

    if sales_return.total_refund_amount <= 0:
        raise ApplicationError("This return has no refund amount to post.")

    sales_order = sales_return.sales_order
    returns_account = get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.SALES_RETURNS)
    ar_account = get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.ACCOUNTS_RECEIVABLE)

    lines = [
        {"account": returns_account, "debit": sales_return.total_refund_amount, "customer": sales_order.customer, "description": sales_return.return_number},
        {"account": ar_account, "credit": sales_return.total_refund_amount, "customer": sales_order.customer, "description": sales_return.return_number},
    ]

    restockable = [
        (line.sales_order_line.product, line.quantity)
        for line in sales_return.lines.select_related("sales_order_line__product")
        if line.is_restockable
    ]
    if restockable:
        # Restocking reverses COGS the OTHER way round from a sale (Dr
        # Inventory / Cr COGS) — built directly rather than reusing
        # `_cogs_lines()`'s own Dr COGS/Cr Inventory shape and swapping
        # it, so the intent reads plainly instead of being inferred.
        total_restocked_cost = Decimal("0")
        for product, quantity in restockable:
            total_restocked_cost += _round((product.cost_price or Decimal("0")) * Decimal(quantity))
        if total_restocked_cost > 0:
            try:
                cogs_account = get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.COGS)
                inventory_account = get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.INVENTORY)
                lines.append({"account": inventory_account, "debit": total_restocked_cost, "description": "Restocked inventory"})
                lines.append({"account": cogs_account, "credit": total_restocked_cost, "description": "COGS reversal"})
            except ApplicationError:
                logger.info("accounting.cogs_posting_skipped", extra={"reason": "COGS/INVENTORY mapping not configured"})

    entry_date = sales_return.completed_at.date() if sales_return.completed_at else sales_return.created_at.date()
    entry = create_journal_entry(
        tenant=tenant, business=business, entry_date=entry_date, description=f"Return {sales_return.return_number}",
        reference=sales_order.order_number, source_type=JournalSourceType.RETURN, source_id=source_id, lines=lines,
    )
    return post_journal_entry(journal_entry=entry)


@transaction.atomic
def post_courier_payout_to_accounting(payout):
    """Dr Bank / Cr Cash With the Courier, once the platform has passed the money
    on. Without that account the money was already booked as bank."""
    tenant = payout.tenant
    if not _uses_courier_cash(tenant):
        return None
    business = _resolve_business(tenant)
    source_id = f"courier-payout-{payout.pk}"
    existing = _existing_entry(business, JournalSourceType.OTHER, source_id)
    if existing is not None:
        return existing
    words = f"Courier cash paid out {payout.reference}"
    lines = [
        {"account": get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.BANK), "debit": payout.amount, "description": words},
        {"account": get_mapped_account(tenant=tenant, mapping_type=AccountMappingType.COURIER_CASH), "credit": payout.amount, "description": words},
    ]
    entry = create_journal_entry(
        tenant=tenant, business=business, entry_date=payout.paid_on, description=words, reference=payout.reference[:100],
        source_type=JournalSourceType.OTHER, source_id=source_id, lines=lines,
    )
    return post_journal_entry(journal_entry=entry)

"""
POSSession service layer (Phase 13 spec sections 7-8, 10, 30-31).

CONCURRENCY (spec section 8): opening a session locks the REGISTER row
first (`select_for_update()`), then checks for an existing OPEN session
— serializing two concurrent "open" requests for the same register so
only one can ever win, with the DB's own `unique_open_session_per_register`
constraint as the final backstop (an `IntegrityError` race is still
possible in theory under REPEATABLE READ+ isolation and is translated
to the same friendly `ApplicationError`).

EXPECTED CASH IS ALWAYS SERVER-COMPUTED (spec section 10) — never a
client-supplied value. See `calculate_expected_cash()`:

    expected = opening_cash + cash_sales + CASH_IN - CASH_OUT

`cash_sales` is now (Phase 14) the sum of every SUCCESSFUL cash
`PaymentTransaction` (type PAYMENT, minus type REFUND) recorded against
a SalesOrder that came from a POSCart of this session — see
`apps.payments.selectors.cash_payment_transactions_for_session()`. This
replaces Phase 13's own `POSCart.tender_type`-label approximation
(documented back then as "no payment-amount tracking yet... a
deliberate, stated scope limit for a future Payments phase to refine")
now that real per-transaction amounts exist, and correctly represents a
split-tender sale (only the CASH portion counts, not the full order
total the way the old approximation did).
"""

import logging
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from apps.payments.selectors import cash_payment_transactions_for_session, cash_refund_transactions_for_session

from ..models import CashMovementType, POSCartStatus, POSRegister, POSSession, POSSessionStatus

logger = logging.getLogger("erpfornepal.pos")


@transaction.atomic
def open_session(*, tenant, register, cashier, opening_cash, notes=""):
    if opening_cash < 0:
        raise ApplicationError("Opening cash cannot be negative.")

    register = POSRegister.objects.select_for_update().get(pk=register.pk)
    if register.business.tenant_id != tenant.id:
        raise ApplicationError("This register does not belong to the current tenant.")
    if not register.is_active:
        raise ApplicationError("Cannot open a session on an inactive register.")
    if POSSession.objects.filter(register=register, status=POSSessionStatus.OPEN).exists():
        raise ApplicationError("This register already has an open session.")

    try:
        session = POSSession(tenant=tenant, register=register, cashier=cashier, opening_cash=opening_cash, notes=notes)
        session.full_clean(exclude=["tenant"])
        session.save()
    except IntegrityError:
        raise ApplicationError("This register already has an open session.")
    logger.info("pos.session_opened", extra={"session_id": session.pk, "register_id": register.pk, "cashier_id": cashier.pk})
    return session


def calculate_cash_sales(*, session):
    """Net cash actually taken in the drawer for this session's sales:
    successful cash PAYMENT transactions minus successful cash REFUND
    transactions (Phase 14 — see this module's own docstring)."""
    cash_in_payments = sum((t.amount for t in cash_payment_transactions_for_session(session)), Decimal("0"))
    cash_refunds = sum((t.amount for t in cash_refund_transactions_for_session(session)), Decimal("0"))
    return cash_in_payments - cash_refunds


def calculate_expected_cash(*, session):
    cash_in = sum(
        (m.amount for m in session.cash_movements.filter(movement_type=CashMovementType.CASH_IN)), Decimal("0")
    )
    cash_out = sum(
        (m.amount for m in session.cash_movements.filter(movement_type=CashMovementType.CASH_OUT)), Decimal("0")
    )
    cash_sales = calculate_cash_sales(session=session)
    return session.opening_cash + cash_sales + cash_in - cash_out


@transaction.atomic
def close_session(*, session, closing_cash, closed_by=None, notes=...):
    session = POSSession.objects.select_for_update().get(pk=session.pk)
    if session.status != POSSessionStatus.OPEN:
        raise ApplicationError("This session is already closed.")

    expected_cash = calculate_expected_cash(session=session)
    session.expected_cash = expected_cash
    session.closing_cash = closing_cash
    session.cash_difference = closing_cash - expected_cash
    session.status = POSSessionStatus.CLOSED
    session.closed_by = closed_by
    session.closed_at = timezone.now()
    if notes is not ...:
        session.notes = notes
    session.full_clean(exclude=["tenant"])
    session.save()
    logger.info(
        "pos.session_closed",
        extra={"session_id": session.pk, "expected_cash": str(expected_cash), "cash_difference": str(session.cash_difference)},
    )
    return session


def calculate_session_summary(*, session):
    """Read-only session report data (spec section 31) — not a
    reporting module, just what POS itself needs to show at close."""
    completed_carts = list(session.carts.filter(status=POSCartStatus.COMPLETED, sales_order__isnull=False).select_related("sales_order"))
    orders = [cart.sales_order for cart in completed_carts]

    gross_sales = sum((so.subtotal for so in orders), Decimal("0"))
    discounts = sum((so.discount_amount for so in orders), Decimal("0"))
    taxes = sum((so.tax_amount for so in orders), Decimal("0"))
    net_sales = sum((so.total_amount for so in orders), Decimal("0"))
    cash_sales = calculate_cash_sales(session=session)

    cash_in = sum((m.amount for m in session.cash_movements.filter(movement_type=CashMovementType.CASH_IN)), Decimal("0"))
    cash_out = sum((m.amount for m in session.cash_movements.filter(movement_type=CashMovementType.CASH_OUT)), Decimal("0"))

    return {
        "number_of_sales": len(orders),
        "gross_sales": gross_sales,
        "discounts": discounts,
        "taxes": taxes,
        "net_sales": net_sales,
        "cash_sales": cash_sales,
        "opening_cash": session.opening_cash,
        "cash_in": cash_in,
        "cash_out": cash_out,
        "expected_cash": session.expected_cash if session.expected_cash is not None else calculate_expected_cash(session=session),
        "closing_cash": session.closing_cash,
        "cash_difference": session.cash_difference,
        "cashier": session.cashier,
        "register": session.register,
        "branch": session.register.branch,
        "warehouse": session.register.warehouse,
        "opened_at": session.opened_at,
        "closed_at": session.closed_at,
    }

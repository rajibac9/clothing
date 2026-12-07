"""
Expense service layer — the ONE place an Expense is created, mutated,
or moved through its lifecycle (Phase 16 spec sections 8-13, 22-24, 28).

STATUS IS A ONE-WAY GRAPH WITH ONE RESUBMISSION EDGE (see
`models/choices.py:ExpenseStatus`'s own docstring): every transition
below goes through `_transition()`, which locks the row and checks
`VALID_EXPENSE_TRANSITIONS` — a client can never set `status`/
`approved_by`/`paid_at`/etc. directly (spec section 23's own explicit
warning), only ever through these named actions.

SELF-APPROVAL (spec section 24): `approve_expense()` refuses when the
approver is the same user who created OR submitted the expense, UNLESS
that approver separately holds `expenses.expense.approve_own` — a
distinct, narrower permission checked here in the SERVICE layer (not a
hard-coded role name), via `apps.roles.engine.has_permission`.

IMMUTABILITY ONCE PAID (spec section 22): `update_expense()` refuses to
touch the financial-identity fields once the expense is no longer
`DRAFT` — see `_require_editable()`.
"""

import logging

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from apps.roles.engine import has_permission
from apps.tenants.models import MembershipStatus, TenantMembership

from ..models import Expense, ExpenseStatus
from .calculations import calculate_expense_totals
from .numbering import next_expense_number

logger = logging.getLogger("erpfornepal.expenses")

VALID_EXPENSE_TRANSITIONS = {
    ExpenseStatus.DRAFT: {ExpenseStatus.SUBMITTED, ExpenseStatus.CANCELLED},
    ExpenseStatus.SUBMITTED: {ExpenseStatus.APPROVED, ExpenseStatus.REJECTED, ExpenseStatus.CANCELLED},
    ExpenseStatus.APPROVED: {ExpenseStatus.PAID, ExpenseStatus.CANCELLED},
    ExpenseStatus.REJECTED: {ExpenseStatus.SUBMITTED, ExpenseStatus.CANCELLED},
    ExpenseStatus.PAID: set(),
    ExpenseStatus.CANCELLED: set(),
}

# The only fields update_expense() will still touch once the expense
# has left DRAFT (spec section 22 only actually requires this from
# PAID onward, but the SAME restriction applied uniformly from
# SUBMITTED — spec section 13's "editing should be restricted" for
# SUBMITTED — is simpler and safer than trying to draw two different
# lines). Mirrors SalesOrder's own identical "only notes can change
# once locked" convention exactly.
ALWAYS_EDITABLE_FIELDS = {"notes", "internal_notes"}


def _require_editable(expense):
    if expense.status != ExpenseStatus.DRAFT:
        raise ApplicationError(f"This expense cannot be edited while it is '{expense.status}'.")


def _transition(*, expense, to_status):
    expense = Expense.objects.select_for_update().get(pk=expense.pk)
    allowed = VALID_EXPENSE_TRANSITIONS.get(expense.status, set())
    if to_status not in allowed:
        raise ApplicationError(f"Cannot move an expense from '{expense.status}' to '{to_status}'.")
    return expense


def validate_expense_context(*, tenant, business, category, payee=None, supplier=None, branch=None, warehouse=None, employee=None, payment_method=None):
    """Never trust client-supplied ownership (spec section 10, 27) —
    every related object is checked against the SAME tenant/business,
    explicitly, server-side."""
    if business.tenant_id != tenant.id:
        raise ApplicationError("This business does not belong to the current tenant.")
    if category.tenant_id != tenant.id:
        raise ApplicationError("This category does not belong to the current tenant.")
    if not category.is_active:
        raise ApplicationError(f"'{category.name}' is not active and cannot be used for new expenses.")

    if payee is not None:
        if payee.tenant_id != tenant.id:
            raise ApplicationError("This payee does not belong to the current tenant.")
        if not payee.is_active:
            raise ApplicationError(f"'{payee.name}' is not active and cannot be used for new expenses.")
    if supplier is not None and supplier.tenant_id != tenant.id:
        raise ApplicationError("This supplier does not belong to the current tenant.")

    if branch is not None and branch.business_id != business.id:
        raise ApplicationError("This branch does not belong to the given business.")
    if warehouse is not None:
        if warehouse.business_id != business.id:
            raise ApplicationError("This warehouse does not belong to the given business.")
        if warehouse.branch_id is not None and branch is not None and warehouse.branch_id != branch.id:
            raise ApplicationError("This warehouse belongs to a different branch than the one given.")

    if employee is not None:
        is_member = TenantMembership.objects.filter(user=employee, tenant=tenant, status=MembershipStatus.ACTIVE).exists()
        if not is_member:
            raise ApplicationError("This employee is not an active member of the current tenant.")

    if payment_method is not None and payment_method.tenant_id is not None and payment_method.tenant_id != tenant.id:
        raise ApplicationError("This payment method does not belong to the current tenant.")


@transaction.atomic
def create_expense(
    *, tenant, business, category, expense_date, subtotal, currency, tax_amount=None, tax_rate=None,
    payee=None, supplier=None, branch=None, warehouse=None, employee=None, payment_method=None,
    description="", reference_number="", payment_reference="", notes="", internal_notes="",
    created_by=None, idempotency_key="",
):
    if idempotency_key:
        existing = Expense.objects.filter(business=business, idempotency_key=idempotency_key).first()
        if existing is not None:
            return existing

    validate_expense_context(
        tenant=tenant, business=business, category=category, payee=payee, supplier=supplier,
        branch=branch, warehouse=warehouse, employee=employee, payment_method=payment_method,
    )
    subtotal, tax_amount, total_amount = calculate_expense_totals(subtotal=subtotal, tax_amount=tax_amount)

    expense = Expense(
        business=business, category=category, payee=payee, supplier=supplier, branch=branch, warehouse=warehouse,
        employee=employee, expense_number=next_expense_number(tenant=tenant), expense_date=expense_date,
        description=description, reference_number=reference_number, currency=currency, subtotal=subtotal,
        tax_rate=tax_rate, tax_amount=tax_amount, total_amount=total_amount, payment_method=payment_method,
        payment_reference=payment_reference, notes=notes, internal_notes=internal_notes, created_by=created_by,
        idempotency_key=idempotency_key,
    )
    expense.full_clean(exclude=["business", "expense_number"])
    expense.save()
    logger.info("expenses.expense_created", extra={"expense_id": expense.pk, "tenant_id": tenant.pk, "total_amount": str(total_amount)})
    return expense


@transaction.atomic
def update_expense(*, expense, tenant, **fields):
    if not fields:
        return expense

    restricted = set(fields) - ALWAYS_EDITABLE_FIELDS
    if restricted and not expense.is_editable:
        raise ApplicationError(f"Only notes can be changed while the expense is '{expense.status}'.")

    recalculate = bool({"subtotal", "tax_amount"} & set(fields))
    business = fields.get("business", expense.business)
    category = fields.get("category", expense.category)
    payee = fields.get("payee", expense.payee)
    supplier = fields.get("supplier", expense.supplier)
    branch = fields.get("branch", expense.branch)
    warehouse = fields.get("warehouse", expense.warehouse)
    employee = fields.get("employee", expense.employee)
    payment_method = fields.get("payment_method", expense.payment_method)
    validate_expense_context(
        tenant=tenant, business=business, category=category, payee=payee, supplier=supplier,
        branch=branch, warehouse=warehouse, employee=employee, payment_method=payment_method,
    )

    for field, value in fields.items():
        setattr(expense, field, value)

    if recalculate:
        expense.subtotal, expense.tax_amount, expense.total_amount = calculate_expense_totals(
            subtotal=expense.subtotal, tax_amount=expense.tax_amount
        )

    expense.full_clean(exclude=["business", "expense_number"])
    expense.save()
    logger.info("expenses.expense_updated", extra={"expense_id": expense.pk})
    return expense


@transaction.atomic
def delete_draft_expense(*, expense):
    """Hard delete — allowed ONLY while DRAFT (spec section 36); every
    later status is historical financial data and must stay readable."""
    _require_editable(expense)
    expense_id = expense.pk
    expense.delete()
    logger.info("expenses.expense_deleted", extra={"expense_id": expense_id})


@transaction.atomic
def submit_expense(*, expense, actor=None):
    expense = _transition(expense=expense, to_status=ExpenseStatus.SUBMITTED)
    expense.status = ExpenseStatus.SUBMITTED
    expense.submitted_by = actor
    expense.submitted_at = timezone.now()
    expense.save(update_fields=["status", "submitted_by", "submitted_at", "updated_at"])
    logger.info("expenses.expense_submitted", extra={"expense_id": expense.pk})
    return expense


@transaction.atomic
def approve_expense(*, expense, actor, tenant):
    expense = _transition(expense=expense, to_status=ExpenseStatus.APPROVED)

    is_own = actor is not None and actor.id in {expense.created_by_id, expense.submitted_by_id}
    if is_own and not has_permission(actor, tenant, "expenses.expense.approve_own"):
        raise ApplicationError("You cannot approve an expense you created or submitted yourself.")

    expense.status = ExpenseStatus.APPROVED
    expense.approved_by = actor
    expense.approved_at = timezone.now()
    expense.save(update_fields=["status", "approved_by", "approved_at", "updated_at"])
    logger.info("expenses.expense_approved", extra={"expense_id": expense.pk})
    return expense


@transaction.atomic
def reject_expense(*, expense, actor=None, rejection_reason=""):
    if not rejection_reason:
        raise ApplicationError("A rejection reason is required.")
    expense = _transition(expense=expense, to_status=ExpenseStatus.REJECTED)
    expense.status = ExpenseStatus.REJECTED
    expense.rejected_by = actor
    expense.rejected_at = timezone.now()
    expense.rejection_reason = rejection_reason
    expense.save(update_fields=["status", "rejected_by", "rejected_at", "rejection_reason", "updated_at"])
    logger.info("expenses.expense_rejected", extra={"expense_id": expense.pk})
    return expense


@transaction.atomic
def pay_expense(*, expense, actor=None, payment_method=None, payment_reference=...):
    expense = _transition(expense=expense, to_status=ExpenseStatus.PAID)
    if payment_method is not None:
        expense.payment_method = payment_method
    if payment_reference is not ...:
        expense.payment_reference = payment_reference
    expense.status = ExpenseStatus.PAID
    expense.paid_by = actor
    expense.paid_at = timezone.now()
    expense.full_clean(exclude=["business", "expense_number"])
    expense.save()
    logger.info("expenses.expense_paid", extra={"expense_id": expense.pk, "total_amount": str(expense.total_amount)})
    return expense


@transaction.atomic
def cancel_expense(*, expense, actor=None):
    expense = _transition(expense=expense, to_status=ExpenseStatus.CANCELLED)
    expense.status = ExpenseStatus.CANCELLED
    expense.cancelled_by = actor
    expense.cancelled_at = timezone.now()
    expense.save(update_fields=["status", "cancelled_by", "cancelled_at", "updated_at"])
    logger.info("expenses.expense_cancelled", extra={"expense_id": expense.pk})
    return expense

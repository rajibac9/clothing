"""
Expense (Phase 16 spec sections 8-18). "The business spent money on
this" — never a customer payment, never accounting/GL (see this app's
own package docstring in services/expenses.py for the full boundary).

BUSINESS OWNERSHIP DECISION (spec section 4 asks this be inspected and
explained before implementation): every other tenant-scoped DOCUMENT in
this project (PurchaseOrder, SalesOrder, Payment, SalesReturn) rejects
a mandatory `business` FK and inherits `TenantOwnedModel` directly,
because a `BusinessProfile` is optional, deferred registration
paperwork never required to place an order or take a payment. Expense
is the one exception, and deliberately so: spec section 10's own
business/branch/warehouse consistency rules ("branch.business must
equal expense.business") are meaningless without a real `business`
column to compare against, and `Branch`/`Warehouse` are already
`BusinessOwnedModel` themselves — you cannot reference a branch or
warehouse at all until a `BusinessProfile` exists. So unlike a
PurchaseOrder (which spans two independent, already-tenant-scoped
relations — Rule 31/35), an Expense has exactly ONE owning hierarchy
(business -> optionally branch -> optionally warehouse), the same
single-owner shape `Branch`/`Warehouse` are already in. `Expense`
therefore inherits `apps.businesses.models.BusinessOwnedModel` directly
— `tenant` is reached via `business.tenant`, exactly like Branch/
Warehouse, with the identical `.for_tenant(tenant)` signature
`TenantScopedQuerySetMixin` already knows how to call.

PAYMENT METHOD REUSE (spec sections 3, 17 — do not duplicate a payment
method system): `payment_method` is a direct FK to Phase 14's own
`payments.PaymentMethod` (CASH/CARD/BANK_TRANSFER/DIGITAL_WALLET/OTHER,
system + tenant-custom), NOT a new enum and NOT a copy of Phase 14's
choices. `payment_reference` is a plain business/reference string (a
bank reference, a cheque number) — explicitly NOT a `PaymentTransaction`
(spec section 18); nothing here ever stores a card number, CVV, or any
payment secret.

PAYEE / SUPPLIER (spec section 7): `payee` (generic — landlord, utility
company, government office, employee, ...) and `supplier` (optional,
only when the payee genuinely already exists as a full Supplier record)
are two SEPARATE optional FKs, never one collapsed into the other — see
`models/payee.py`'s own docstring for why forcing every expense payee
to be a Supplier would be wrong.

EMPLOYEE ASSOCIATION (spec section 11): there is no dedicated Employee
model in this project yet (`employees.employee` is still only a Phase
04 RBAC catalog placeholder for a future HR module — see
`apps/roles/management/commands/seed_rbac.py`). `employee` here is
`apps.accounts.User`, the exact same actor reference every other phase
already uses for `created_by`/`approved_by`/etc. — useful for employee
reimbursement/travel-expense scenarios without inventing a placeholder
model or implementing any payroll/HR concept.

MONEY FIELDS: `subtotal`/`tax_amount` are the two inputs; `total_amount`
is ALWAYS server-recalculated (`services/calculations.py`), never
independently settable by a client, exactly like every other commercial
document in this project (PurchaseOrder, SalesOrder). `tax_rate` is an
OPTIONAL snapshot value (a percentage, informational) — Phase 16 does
not implement a tax engine; if present, it is never re-derived or
validated against `tax_amount`, purely a convenience the client may or
may not have used to arrive at that number.

IMMUTABILITY (spec section 22): once `PAID`, `update_expense()` refuses
to change `subtotal`/`tax_amount`/`currency`/`category`/`payee`/
`supplier`/`payment_method`/`payment_reference`/`expense_date` — see
`services/expenses.py:_require_editable()`. `notes` (not
`internal_notes`) stays editable even then, mirroring `SalesOrder`'s
own "only notes can change once locked" convention.
"""

import uuid
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from common.validators import CURRENCY_CODE_VALIDATOR

from apps.businesses.models import BusinessOwnedModel

from .choices import ExpenseStatus


class Expense(BusinessOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    expense_number = models.CharField(max_length=32, editable=False, help_text="Server-generated (see services/numbering.py).")
    status = models.CharField(max_length=10, choices=ExpenseStatus.choices, default=ExpenseStatus.DRAFT, db_index=True)

    category = models.ForeignKey("expenses.ExpenseCategory", on_delete=models.PROTECT, related_name="expenses")
    payee = models.ForeignKey("expenses.ExpensePayee", null=True, blank=True, on_delete=models.PROTECT, related_name="expenses")
    supplier = models.ForeignKey("suppliers.Supplier", null=True, blank=True, on_delete=models.PROTECT, related_name="expenses")
    branch = models.ForeignKey("branches.Branch", null=True, blank=True, on_delete=models.PROTECT, related_name="expenses")
    warehouse = models.ForeignKey("warehouses.Warehouse", null=True, blank=True, on_delete=models.PROTECT, related_name="expenses")
    employee = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
        help_text="For reimbursement/travel-expense scenarios — see this module's own docstring.",
    )

    expense_date = models.DateField()
    description = models.CharField(max_length=255, blank=True)
    reference_number = models.CharField(max_length=100, blank=True, help_text="The vendor's own invoice/bill/receipt number.")

    currency = models.CharField(max_length=3, validators=[CURRENCY_CODE_VALIDATOR])
    subtotal = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(0)])
    tax_rate = models.DecimalField(
        max_digits=6, decimal_places=3, null=True, blank=True, validators=[MinValueValidator(0)],
        help_text="Optional informational percentage snapshot — never re-derived or validated against tax_amount.",
    )
    tax_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    total_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])

    payment_method = models.ForeignKey("payments.PaymentMethod", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    payment_reference = models.CharField(max_length=100, blank=True)

    notes = models.TextField(blank=True)
    internal_notes = models.TextField(blank=True)

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    submitted_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    approved_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    rejected_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    paid_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cancelled_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    submitted_at = models.DateTimeField(null=True, blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    rejected_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.CharField(max_length=255, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    # Idempotency (spec section 30), checked at CREATION only — the same
    # convention every other document header in this project follows
    # (GoodsReceipt, SalesFulfillment, Payment, POSCart, SalesReturn).
    idempotency_key = models.CharField(max_length=100, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["business", "expense_number"], name="unique_expense_number_per_business"),
            models.UniqueConstraint(
                fields=["business", "idempotency_key"],
                condition=models.Q(idempotency_key__gt=""),
                name="unique_expense_idempotency_key_per_business",
            ),
        ]
        indexes = [
            models.Index(fields=["business", "status"]),
            models.Index(fields=["expense_number"]),
            models.Index(fields=["category"]),
            models.Index(fields=["payee"]),
            models.Index(fields=["expense_date"]),
        ]

    def __str__(self):
        return f"{self.expense_number} ({self.status})"

    @property
    def is_editable(self):
        return self.status == ExpenseStatus.DRAFT

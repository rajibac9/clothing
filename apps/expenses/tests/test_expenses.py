from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.expenses.models import ExpenseStatus
from apps.expenses.services import create_expense, delete_draft_expense, update_expense

from .factories import make_branch, make_category, make_expense, make_payee, make_supplier, make_tenant_with_business, make_warehouse


class CreateExpenseTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.category = make_category(self.tenant)

    def test_expense_number_format(self):
        expense = make_expense(self.tenant, self.business, category=self.category, created_by=self.owner)
        self.assertRegex(expense.expense_number, r"^EXP-\d{4}-\d{6}$")

    def test_defaults_to_draft(self):
        expense = make_expense(self.tenant, self.business, category=self.category, created_by=self.owner)
        self.assertEqual(expense.status, ExpenseStatus.DRAFT)

    def test_total_amount_computed_server_side(self):
        expense = make_expense(self.tenant, self.business, category=self.category, subtotal=Decimal("100"), tax_amount=Decimal("13"), created_by=self.owner)
        self.assertEqual(expense.total_amount, Decimal("113.0000"))

    def test_client_supplied_total_amount_is_ignored(self):
        """There is no `total_amount` parameter on create_expense() at
        all — the server ALWAYS computes it (spec section 14)."""
        expense = create_expense(
            tenant=self.tenant, business=self.business, category=self.category, expense_date="2026-01-01",
            subtotal=Decimal("50"), tax_amount=Decimal("5"), currency="NPR", created_by=self.owner,
        )
        self.assertEqual(expense.total_amount, Decimal("55.0000"))

    def test_negative_subtotal_rejected(self):
        with self.assertRaises(ApplicationError):
            create_expense(
                tenant=self.tenant, business=self.business, category=self.category, expense_date="2026-01-01",
                subtotal=Decimal("-10"), currency="NPR", created_by=self.owner,
            )

    def test_negative_tax_amount_rejected(self):
        with self.assertRaises(ApplicationError):
            create_expense(
                tenant=self.tenant, business=self.business, category=self.category, expense_date="2026-01-01",
                subtotal=Decimal("10"), tax_amount=Decimal("-1"), currency="NPR", created_by=self.owner,
            )

    def test_cross_tenant_category_rejected(self):
        other_tenant, _, other_business = make_tenant_with_business()
        with self.assertRaises(ApplicationError):
            create_expense(
                tenant=other_tenant, business=other_business, category=self.category, expense_date="2026-01-01",
                subtotal=Decimal("10"), currency="NPR", created_by=self.owner,
            )

    def test_idempotency_key_returns_same_expense(self):
        e1 = make_expense(self.tenant, self.business, category=self.category, created_by=self.owner, idempotency_key="retry-1")
        e2 = make_expense(self.tenant, self.business, category=self.category, created_by=self.owner, idempotency_key="retry-1")
        self.assertEqual(e1.pk, e2.pk)


class BusinessContextValidationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.category = make_category(self.tenant)

    def test_business_wide_expense_needs_no_branch_or_warehouse(self):
        expense = make_expense(self.tenant, self.business, category=self.category, created_by=self.owner)
        self.assertIsNone(expense.branch_id)
        self.assertIsNone(expense.warehouse_id)

    def test_branch_expense(self):
        branch = make_branch(self.business)
        expense = make_expense(self.tenant, self.business, category=self.category, branch=branch, created_by=self.owner)
        self.assertEqual(expense.branch_id, branch.id)

    def test_warehouse_expense(self):
        branch = make_branch(self.business)
        warehouse = make_warehouse(self.business, branch=branch)
        expense = make_expense(self.tenant, self.business, category=self.category, branch=branch, warehouse=warehouse, created_by=self.owner)
        self.assertEqual(expense.warehouse_id, warehouse.id)

    def test_branch_from_another_business_rejected(self):
        other_tenant, _, other_business = make_tenant_with_business()
        other_branch = make_branch(other_business)
        with self.assertRaises(ApplicationError):
            make_expense(self.tenant, self.business, category=self.category, branch=other_branch, created_by=self.owner)

    def test_warehouse_from_another_business_rejected(self):
        other_tenant, _, other_business = make_tenant_with_business()
        other_warehouse = make_warehouse(other_business)
        with self.assertRaises(ApplicationError):
            make_expense(self.tenant, self.business, category=self.category, warehouse=other_warehouse, created_by=self.owner)

    def test_warehouse_belonging_to_different_branch_rejected(self):
        branch_a = make_branch(self.business, name="Branch A")
        branch_b = make_branch(self.business, name="Branch B")
        warehouse_b = make_warehouse(self.business, branch=branch_b)
        with self.assertRaises(ApplicationError):
            make_expense(self.tenant, self.business, category=self.category, branch=branch_a, warehouse=warehouse_b, created_by=self.owner)

    def test_central_warehouse_with_no_branch_is_compatible_with_any_branch(self):
        branch = make_branch(self.business)
        central_warehouse = make_warehouse(self.business)  # branch=None
        expense = make_expense(self.tenant, self.business, category=self.category, branch=branch, warehouse=central_warehouse, created_by=self.owner)
        self.assertEqual(expense.warehouse_id, central_warehouse.id)


class UpdateExpenseTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.category = make_category(self.tenant)
        self.expense = make_expense(self.tenant, self.business, category=self.category, subtotal=Decimal("100"), created_by=self.owner)

    def test_update_recalculates_total(self):
        expense = update_expense(expense=self.expense, tenant=self.tenant, subtotal=Decimal("200"), tax_amount=Decimal("20"))
        self.assertEqual(expense.total_amount, Decimal("220.0000"))

    def test_notes_editable_when_draft(self):
        expense = update_expense(expense=self.expense, tenant=self.tenant, notes="updated note")
        self.assertEqual(expense.notes, "updated note")

    def test_delete_draft_expense(self):
        expense_id = self.expense.pk
        delete_draft_expense(expense=self.expense)
        from apps.expenses.models import Expense

        self.assertFalse(Expense.objects.filter(pk=expense_id).exists())

from django.test import TestCase

from apps.expenses.services import activate_expense_payee, deactivate_expense_payee, update_expense_payee

from .factories import make_payee, make_supplier, make_tenant_with_business


class ExpensePayeeServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_create_generic_payee(self):
        payee = make_payee(self.tenant, name="City Water Authority", payee_type="utility_provider")
        self.assertEqual(payee.payee_type, "utility_provider")
        self.assertTrue(payee.is_active)

    def test_update_payee(self):
        payee = make_payee(self.tenant)
        payee = update_expense_payee(payee=payee, phone="555-1234")
        self.assertEqual(payee.phone, "555-1234")

    def test_deactivate_and_reactivate(self):
        payee = make_payee(self.tenant)
        payee = deactivate_expense_payee(payee=payee)
        self.assertFalse(payee.is_active)
        payee = activate_expense_payee(payee=payee)
        self.assertTrue(payee.is_active)

    def test_deactivated_payee_cannot_be_used_for_new_expense(self):
        from common.exceptions.exceptions import ApplicationError

        from apps.expenses.services import create_expense
        from .factories import make_category

        payee = deactivate_expense_payee(payee=make_payee(self.tenant))
        category = make_category(self.tenant)
        with self.assertRaises(ApplicationError):
            create_expense(
                tenant=self.tenant, business=self.business, category=category, payee=payee,
                expense_date="2026-01-01", subtotal="10", currency="NPR", created_by=self.owner,
            )

    def test_supplier_can_be_referenced_directly_without_a_payee(self):
        """spec section 7 — an expense's `supplier` is a separate,
        optional field from `payee`, never forced into one or the other."""
        from apps.expenses.services import create_expense
        from .factories import make_category

        supplier = make_supplier(self.tenant)
        category = make_category(self.tenant)
        expense = create_expense(
            tenant=self.tenant, business=self.business, category=category, supplier=supplier,
            expense_date="2026-01-01", subtotal="10", currency="NPR", created_by=self.owner,
        )
        self.assertIsNone(expense.payee_id)
        self.assertEqual(expense.supplier_id, supplier.id)

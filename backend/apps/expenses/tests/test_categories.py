from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.expenses.services import activate_expense_category, deactivate_expense_category, update_expense_category

from .factories import make_category, make_tenant_with_business


class ExpenseCategoryServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_create_category(self):
        category = make_category(self.tenant, name="Electricity", code="ELEC")
        self.assertEqual(category.tenant_id, self.tenant.id)
        self.assertTrue(category.is_active)

    def test_duplicate_code_within_tenant_rejected(self):
        make_category(self.tenant, code="DUPCAT")
        with self.assertRaises(ApplicationError):
            make_category(self.tenant, name="Other", code="dupcat")

    def test_same_code_allowed_across_tenants(self):
        other_tenant, _, _ = make_tenant_with_business()
        make_category(self.tenant, code="SHAREDCAT")
        category = make_category(other_tenant, code="SHAREDCAT")
        self.assertEqual(category.code, "SHAREDCAT")

    def test_code_is_uppercased(self):
        category = make_category(self.tenant, code="lowercase-cat")
        self.assertEqual(category.code, "LOWERCASE-CAT")

    def test_hierarchical_category(self):
        parent = make_category(self.tenant, name="Utilities", code="UTIL")
        child = make_category(self.tenant, name="Electricity", code="ELEC2", parent=parent)
        self.assertEqual(child.parent_id, parent.id)

    def test_cannot_use_parent_from_another_tenant(self):
        other_tenant, _, _ = make_tenant_with_business()
        other_parent = make_category(other_tenant, code="OTHERPARENT")
        with self.assertRaises(ApplicationError):
            make_category(self.tenant, code="CHILD1", parent=other_parent)

    def test_cannot_set_self_as_parent(self):
        category = make_category(self.tenant, code="SELFPARENT")
        with self.assertRaises(ApplicationError):
            update_expense_category(category=category, parent=category)

    def test_cannot_create_circular_hierarchy(self):
        a = make_category(self.tenant, name="A", code="CATA")
        b = make_category(self.tenant, name="B", code="CATB", parent=a)
        c = make_category(self.tenant, name="C", code="CATC", parent=b)
        # Attempting A.parent = C would create A -> C -> B -> A, a cycle.
        with self.assertRaises(ApplicationError):
            update_expense_category(category=a, parent=c)

    def test_deactivate_and_reactivate(self):
        category = make_category(self.tenant, code="TOGGLECAT")
        category = deactivate_expense_category(category=category)
        self.assertFalse(category.is_active)
        category = activate_expense_category(category=category)
        self.assertTrue(category.is_active)

    def test_deactivated_category_cannot_be_used_for_new_expense(self):
        from apps.expenses.services import create_expense

        category = deactivate_expense_category(category=make_category(self.tenant, code="INACTIVECAT"))
        with self.assertRaises(ApplicationError):
            create_expense(
                tenant=self.tenant, business=self.business, category=category, expense_date="2026-01-01",
                subtotal="10", currency="NPR", created_by=self.owner,
            )

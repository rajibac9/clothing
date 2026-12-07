"""Phase 11 spec sections 10, 24, 39, 55 — CustomerGroup CRUD, uniqueness, tenant isolation, lifecycle."""

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.customers.services import activate_customer_group, create_customer_group, deactivate_customer_group, update_customer_group

from .factories import make_customer, make_customer_group, make_tenant_with_owner


class CustomerGroupTests(TestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()

    def test_create_group(self):
        group = make_customer_group(self.tenant, name="Wholesale", code="WHOLESALE")
        self.assertTrue(group.is_active)

    def test_duplicate_code_rejected(self):
        make_customer_group(self.tenant, name="VIP", code="VIP")
        with self.assertRaises(ApplicationError):
            make_customer_group(self.tenant, name="Very Important", code="vip")

    def test_duplicate_name_rejected(self):
        make_customer_group(self.tenant, name="VIP", code="VIP1")
        with self.assertRaises(ApplicationError):
            make_customer_group(self.tenant, name="vip", code="VIP2")

    def test_same_code_allowed_in_different_tenants(self):
        other_tenant, _ = make_tenant_with_owner()
        g1 = make_customer_group(self.tenant, name="VIP", code="VIP")
        g2 = make_customer_group(other_tenant, name="VIP", code="VIP")
        self.assertNotEqual(g1.tenant_id, g2.tenant_id)

    def test_update_group(self):
        group = make_customer_group(self.tenant)
        updated = update_customer_group(group=group, description="Top-tier customers")
        self.assertEqual(updated.description, "Top-tier customers")

    def test_deactivate_and_reactivate_group(self):
        group = make_customer_group(self.tenant)
        deactivated = deactivate_customer_group(group=group)
        self.assertFalse(deactivated.is_active)
        reactivated = activate_customer_group(group=deactivated)
        self.assertTrue(reactivated.is_active)

    def test_assign_group_to_customer(self):
        group = make_customer_group(self.tenant)
        customer = make_customer(self.tenant, customer_group=group)
        self.assertEqual(customer.customer_group_id, group.id)

    def test_inactive_group_cannot_be_assigned_to_new_customer(self):
        group = deactivate_customer_group(group=make_customer_group(self.tenant))
        with self.assertRaises(ApplicationError):
            make_customer(self.tenant, customer_group=group)

    def test_historical_customer_retains_group_after_deactivation(self):
        group = make_customer_group(self.tenant)
        customer = make_customer(self.tenant, customer_group=group)
        deactivate_customer_group(group=group)
        customer.refresh_from_db()
        self.assertEqual(customer.customer_group_id, group.id)

    def test_cross_tenant_group_assignment_rejected(self):
        other_tenant, _ = make_tenant_with_owner()
        foreign_group = make_customer_group(other_tenant)
        with self.assertRaises(ApplicationError):
            make_customer(self.tenant, customer_group=foreign_group)

    def test_group_deletion_protected_by_historical_customers(self):
        """PROTECT on the FK means a group can never be hard-deleted out
        from under a customer that references it."""
        from django.db.models import ProtectedError

        group = make_customer_group(self.tenant)
        make_customer(self.tenant, customer_group=group)
        with self.assertRaises(ProtectedError):
            group.delete()

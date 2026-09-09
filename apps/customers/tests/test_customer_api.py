"""Phase 11 spec sections 4-7, 36, 49, 54 — Customer CRUD, validation, lifecycle, display_name."""

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.customers.services import activate_customer, archive_customer, create_customer, deactivate_customer, suspend_customer, update_customer

from .factories import make_customer, make_tenant_with_owner


class CustomerCreationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()

    def test_create_individual_customer(self):
        customer = make_customer(self.tenant, first_name="Jane", last_name="Smith")
        self.assertEqual(customer.customer_type, "individual")
        self.assertEqual(customer.display_name, "Jane Smith")
        self.assertTrue(customer.customer_number.startswith("CUS-"))
        self.assertEqual(customer.status, "active")

    def test_create_business_customer(self):
        customer = create_customer(tenant=self.tenant, customer_type="business", company_name="ABC Trading Pvt. Ltd.")
        self.assertEqual(customer.display_name, "ABC Trading Pvt. Ltd.")

    def test_individual_requires_a_name(self):
        with self.assertRaises(ApplicationError):
            create_customer(tenant=self.tenant, customer_type="individual")

    def test_individual_with_only_first_name_is_valid(self):
        """Single-name cultures are supported (spec section 7) — neither
        first NOR last name is independently mandatory."""
        customer = create_customer(tenant=self.tenant, customer_type="individual", first_name="Madonna")
        self.assertEqual(customer.display_name, "Madonna")

    def test_business_requires_company_name(self):
        with self.assertRaises(ApplicationError):
            create_customer(tenant=self.tenant, customer_type="business")

    def test_customer_number_sequential_and_unique(self):
        c1 = make_customer(self.tenant, first_name="A")
        c2 = make_customer(self.tenant, first_name="B")
        self.assertNotEqual(c1.customer_number, c2.customer_number)
        suffix1 = int(c1.customer_number.rsplit("-", 1)[1])
        suffix2 = int(c2.customer_number.rsplit("-", 1)[1])
        self.assertEqual(suffix2, suffix1 + 1)

    def test_email_not_required(self):
        customer = make_customer(self.tenant)
        self.assertEqual(customer.email, "")

    def test_email_not_globally_unique(self):
        """Two different customers, even in the same tenant, may share
        an email (spec section 20 — no aggressive uniqueness)."""
        make_customer(self.tenant, first_name="A", email="shared@example.com")
        customer2 = make_customer(self.tenant, first_name="B", email="shared@example.com")
        self.assertEqual(customer2.email, "shared@example.com")


class CustomerUpdateTests(TestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.customer = make_customer(self.tenant)

    def test_update_basic_fields(self):
        updated = update_customer(customer=self.customer, phone="123-456")
        self.assertEqual(updated.phone, "123-456")

    def test_update_to_invalid_name_state_rejected(self):
        with self.assertRaises(ApplicationError):
            update_customer(customer=self.customer, first_name="", last_name="")

    def test_update_customer_type_requires_new_name_fields(self):
        with self.assertRaises(ApplicationError):
            update_customer(customer=self.customer, customer_type="business")


class CustomerLifecycleTests(TestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.customer = make_customer(self.tenant)

    def test_active_to_inactive_and_back(self):
        c = deactivate_customer(customer=self.customer)
        self.assertEqual(c.status, "inactive")
        c = activate_customer(customer=c)
        self.assertEqual(c.status, "active")

    def test_active_to_suspended_and_back(self):
        c = suspend_customer(customer=self.customer)
        self.assertEqual(c.status, "suspended")
        c = activate_customer(customer=c)
        self.assertEqual(c.status, "active")

    def test_active_to_archived_and_back(self):
        """Unlike Product/Supplier, ARCHIVED is reachable back to
        ACTIVE for a Customer (spec section 49's explicit list)."""
        c = archive_customer(customer=self.customer)
        self.assertEqual(c.status, "archived")
        c = activate_customer(customer=c)
        self.assertEqual(c.status, "active")

    def test_inactive_cannot_go_directly_to_suspended(self):
        c = deactivate_customer(customer=self.customer)
        with self.assertRaises(ApplicationError):
            suspend_customer(customer=c)

    def test_inactive_cannot_go_directly_to_archived(self):
        c = deactivate_customer(customer=self.customer)
        with self.assertRaises(ApplicationError):
            archive_customer(customer=c)

    def test_suspended_cannot_go_directly_to_archived(self):
        c = suspend_customer(customer=self.customer)
        with self.assertRaises(ApplicationError):
            archive_customer(customer=c)

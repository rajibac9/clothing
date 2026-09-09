"""Phase 11 spec sections 12-15, 56 — CustomerAddress, primary-per-type rule, tenant isolation."""

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.customers.services import add_customer_address, deactivate_customer_address, set_primary_address, update_customer_address

from .factories import make_customer, make_customer_address, make_tenant_with_owner


class CustomerAddressTests(TestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.customer = make_customer(self.tenant)

    def test_create_address(self):
        address = make_customer_address(self.customer, address_type="home", city="Kathmandu")
        self.assertEqual(address.customer_id, self.customer.id)

    def test_multiple_addresses(self):
        make_customer_address(self.customer, address_type="home")
        make_customer_address(self.customer, address_type="work")
        make_customer_address(self.customer, address_type="billing")
        self.assertEqual(self.customer.addresses.count(), 3)

    def test_first_billing_and_first_shipping_both_become_primary(self):
        make_customer_address(self.customer, address_type="billing", is_primary=True)
        make_customer_address(self.customer, address_type="shipping", is_primary=True)
        primaries = {a.address_type: a for a in self.customer.addresses.filter(is_primary=True)}
        self.assertEqual(set(primaries), {"billing", "shipping"})

    def test_changing_primary_billing_does_not_affect_primary_shipping(self):
        """The type-scoped primary rule (spec section 14) — a customer
        may have a primary billing AND a different primary shipping
        address simultaneously."""
        billing1 = make_customer_address(self.customer, address_type="billing", is_primary=True)
        shipping = make_customer_address(self.customer, address_type="shipping", is_primary=True)
        billing2 = make_customer_address(self.customer, address_type="billing")

        set_primary_address(customer=self.customer, address=billing2)

        billing1.refresh_from_db()
        shipping.refresh_from_db()
        billing2.refresh_from_db()
        self.assertFalse(billing1.is_primary)
        self.assertTrue(billing2.is_primary)
        self.assertTrue(shipping.is_primary)  # untouched

    def test_update_address(self):
        address = make_customer_address(self.customer, city="Pokhara")
        updated = update_customer_address(address=address, city="Lalitpur")
        self.assertEqual(updated.city, "Lalitpur")

    def test_deactivate_address_clears_primary(self):
        address = make_customer_address(self.customer, is_primary=True)
        deactivated = deactivate_customer_address(address=address)
        self.assertFalse(deactivated.is_active)
        self.assertFalse(deactivated.is_primary)

    def test_inactive_address_cannot_be_made_primary(self):
        address = make_customer_address(self.customer, is_active=False)
        with self.assertRaises(ApplicationError):
            set_primary_address(customer=self.customer, address=address)

    def test_address_from_different_customer_cannot_be_promoted(self):
        other_customer = make_customer(self.tenant, first_name="Other")
        foreign_address = make_customer_address(other_customer)
        with self.assertRaises(ApplicationError):
            set_primary_address(customer=self.customer, address=foreign_address)

    def test_billing_and_shipping_can_differ(self):
        billing = make_customer_address(self.customer, address_type="billing", city="Kathmandu", is_primary=True)
        shipping = make_customer_address(self.customer, address_type="shipping", city="Pokhara", is_primary=True)
        self.assertNotEqual(billing.city, shipping.city)

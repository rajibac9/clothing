"""Phase 09 spec sections 10-11, 38, 50 — supplier addresses."""

from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from apps.suppliers.services import SupplierAddressService
from common.exceptions.exceptions import ApplicationError

from .factories import make_supplier, make_tenant_with_owner


def make_address(supplier, address_type="head_office", **fields):
    return SupplierAddressService.add_address(supplier=supplier, address_type=address_type, **fields)


class SupplierAddressServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.supplier = make_supplier(self.tenant)

    def test_multiple_addresses_of_different_types(self):
        make_address(self.supplier, address_type="head_office")
        make_address(self.supplier, address_type="billing")
        make_address(self.supplier, address_type="shipping")
        make_address(self.supplier, address_type="warehouse")
        self.assertEqual(self.supplier.addresses.count(), 4)

    def test_setting_new_primary_clears_old_one_regardless_of_type(self):
        head_office = make_address(self.supplier, address_type="head_office", is_primary=True)
        billing = make_address(self.supplier, address_type="billing")
        SupplierAddressService.set_primary_address(supplier=self.supplier, address=billing)

        head_office.refresh_from_db()
        billing.refresh_from_db()
        self.assertFalse(head_office.is_primary)
        self.assertTrue(billing.is_primary)

    def test_inactive_address_cannot_be_made_primary(self):
        address = make_address(self.supplier)
        SupplierAddressService.deactivate_address(address=address)
        with self.assertRaises(ApplicationError):
            SupplierAddressService.set_primary_address(supplier=self.supplier, address=address)

    def test_only_one_active_primary_address(self):
        make_address(self.supplier, address_type="head_office", is_primary=True)
        billing = make_address(self.supplier, address_type="billing")
        SupplierAddressService.set_primary_address(supplier=self.supplier, address=billing)
        primary_count = self.supplier.addresses.filter(is_primary=True, is_active=True).count()
        self.assertEqual(primary_count, 1)


class SupplierAddressAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.supplier = make_supplier(self.tenant)

    def _headers(self, tenant=None):
        return {"HTTP_X_TENANT_ID": str((tenant or self.tenant).public_id)}

    def test_create_address_via_nested_endpoint(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f"/api/v1/suppliers/{self.supplier.public_id}/addresses/",
            {"address_type": "billing", "city": "Kathmandu", "country": "NP", "is_primary": True},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["city"], "Kathmandu")

    def test_update_address_via_top_level_endpoint(self):
        address = make_address(self.supplier)
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/supplier-addresses/{address.pk}/", {"city": "Pokhara"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["city"], "Pokhara")

    def test_delete_deactivates_address(self):
        address = make_address(self.supplier)
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/supplier-addresses/{address.pk}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        address.refresh_from_db()
        self.assertFalse(address.is_active)

    def test_cross_tenant_address_not_accessible(self):
        other_tenant, other_owner = make_tenant_with_owner()
        other_supplier = make_supplier(other_tenant, name="Foreign Co")
        foreign_address = make_address(other_supplier)

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/supplier-addresses/{foreign_address.pk}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_filter_suppliers_by_address_country(self):
        make_address(self.supplier, address_type="head_office", country="NP", city="Kathmandu")
        other_supplier = make_supplier(self.tenant, name="Other Co", code="OTHER-3")
        make_address(other_supplier, address_type="head_office", country="US", city="Chicago")

        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/suppliers/?country=NP", **self._headers())
        names = {row["name"] for row in response.data["results"]}
        self.assertIn(self.supplier.name, names)
        self.assertNotIn("Other Co", names)

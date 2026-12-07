"""Phase 09 spec sections 8-9, 37, 50 — supplier contacts."""

from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from apps.suppliers.services import SupplierContactService
from common.exceptions.exceptions import ApplicationError

from .factories import make_contact, make_supplier, make_tenant_with_owner


class SupplierContactServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.supplier = make_supplier(self.tenant)

    def test_multiple_contacts_allowed(self):
        make_contact(self.supplier, first_name="John", job_title="Sales Manager")
        make_contact(self.supplier, first_name="Sarah", job_title="Accounts")
        make_contact(self.supplier, first_name="Mike", job_title="Logistics")
        self.assertEqual(self.supplier.contacts.count(), 3)

    def test_first_primary_contact(self):
        contact = make_contact(self.supplier, first_name="John", is_primary=True)
        contact.refresh_from_db()
        self.assertTrue(contact.is_primary)

    def test_setting_new_primary_clears_old_one(self):
        first = make_contact(self.supplier, first_name="John", is_primary=True)
        second = make_contact(self.supplier, first_name="Sarah")
        SupplierContactService.set_primary_contact(supplier=self.supplier, contact=second)

        first.refresh_from_db()
        second.refresh_from_db()
        self.assertFalse(first.is_primary)
        self.assertTrue(second.is_primary)

    def test_only_one_active_primary_contact_at_db_level(self):
        make_contact(self.supplier, first_name="John", is_primary=True)
        # Direct atomic-bypassing attempt still can't produce two primaries
        # through the service layer:
        second = make_contact(self.supplier, first_name="Sarah")
        SupplierContactService.set_primary_contact(supplier=self.supplier, contact=second)
        primary_count = self.supplier.contacts.filter(is_primary=True, is_active=True).count()
        self.assertEqual(primary_count, 1)

    def test_inactive_contact_cannot_be_made_primary(self):
        contact = make_contact(self.supplier, first_name="John")
        SupplierContactService.deactivate_contact(contact=contact)
        with self.assertRaises(ApplicationError):
            SupplierContactService.set_primary_contact(supplier=self.supplier, contact=contact)

    def test_deactivating_primary_clears_flag(self):
        contact = make_contact(self.supplier, first_name="John", is_primary=True)
        SupplierContactService.deactivate_contact(contact=contact)
        contact.refresh_from_db()
        self.assertFalse(contact.is_primary)
        self.assertFalse(contact.is_active)

    def test_contact_from_other_supplier_cannot_be_promoted(self):
        other_supplier = make_supplier(self.tenant, name="Other Co", code="OTHER-1")
        foreign_contact = make_contact(other_supplier, first_name="Foreign")
        with self.assertRaises(ApplicationError):
            SupplierContactService.set_primary_contact(supplier=self.supplier, contact=foreign_contact)


class SupplierContactAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.supplier = make_supplier(self.tenant)

    def _headers(self, tenant=None):
        return {"HTTP_X_TENANT_ID": str((tenant or self.tenant).public_id)}

    def test_create_contact_via_nested_endpoint(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f"/api/v1/suppliers/{self.supplier.public_id}/contacts/",
            {"first_name": "John", "last_name": "Doe", "job_title": "Sales Manager", "is_primary": True},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertTrue(response.data["data"]["is_primary"])

    def test_list_contacts_via_nested_endpoint(self):
        make_contact(self.supplier, first_name="John")
        make_contact(self.supplier, first_name="Sarah")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/suppliers/{self.supplier.public_id}/contacts/", **self._headers())
        self.assertEqual(response.data["count"], 2)

    def test_update_contact_via_top_level_endpoint(self):
        contact = make_contact(self.supplier, first_name="John")
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/supplier-contacts/{contact.pk}/", {"job_title": "Regional Manager"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["job_title"], "Regional Manager")

    def test_promote_to_primary_via_patch(self):
        first = make_contact(self.supplier, first_name="John", is_primary=True)
        second = make_contact(self.supplier, first_name="Sarah")
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/supplier-contacts/{second.pk}/", {"is_primary": True}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        first.refresh_from_db()
        self.assertFalse(first.is_primary)

    def test_delete_deactivates_contact(self):
        contact = make_contact(self.supplier, first_name="John")
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/supplier-contacts/{contact.pk}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        contact.refresh_from_db()
        self.assertFalse(contact.is_active)

    def test_filter_contacts_by_supplier(self):
        other_supplier = make_supplier(self.tenant, name="Other Co", code="OTHER-2")
        make_contact(self.supplier, first_name="John")
        make_contact(other_supplier, first_name="Jane")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/supplier-contacts/?supplier={self.supplier.public_id}", **self._headers())
        names = {row["first_name"] for row in response.data["results"]}
        self.assertEqual(names, {"John"})

    def test_cross_tenant_contact_not_accessible(self):
        other_tenant, other_owner = make_tenant_with_owner()
        other_supplier = make_supplier(other_tenant, name="Foreign Co")
        foreign_contact = make_contact(other_supplier, first_name="Foreign")

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/supplier-contacts/{foreign_contact.pk}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_add_contact_to_foreign_supplier(self):
        other_tenant, other_owner = make_tenant_with_owner()
        foreign_supplier = make_supplier(other_tenant, name="Foreign Co")

        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f"/api/v1/suppliers/{foreign_supplier.public_id}/contacts/",
            {"first_name": "Intruder"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

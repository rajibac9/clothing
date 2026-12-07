"""Phase 09 spec sections 4-7, 36, 50 — supplier CRUD, lifecycle, and
identity rules."""

from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from apps.suppliers.models import SupplierStatus
from apps.suppliers.services import SupplierService
from common.exceptions.exceptions import ApplicationError

from .factories import make_supplier, make_tenant_with_owner


class SupplierServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()

    def test_create_supplier_auto_generates_sequential_code(self):
        s1 = make_supplier(self.tenant, name="First Supplier", code=None)
        s2 = make_supplier(self.tenant, name="Second Supplier", code=None)
        self.assertEqual(s1.code, "SUP-0001")
        self.assertEqual(s2.code, "SUP-0002")

    def test_explicit_code_is_normalized_and_respected(self):
        supplier = make_supplier(self.tenant, code="nike-01")
        self.assertEqual(supplier.code, "NIKE-01")

    def test_duplicate_explicit_code_rejected(self):
        make_supplier(self.tenant, code="DUP-1")
        with self.assertRaises(ApplicationError):
            make_supplier(self.tenant, name="Another", code="dup-1")

    def test_same_name_allowed_across_tenants(self):
        other_tenant, _ = make_tenant_with_owner()
        make_supplier(self.tenant, name="ABC Trading")
        make_supplier(other_tenant, name="ABC Trading")  # no exception — name isn't globally unique

    def test_status_lifecycle_transitions(self):
        supplier = make_supplier(self.tenant)
        SupplierService.suspend_supplier(supplier=supplier)
        supplier.refresh_from_db()
        self.assertEqual(supplier.status, SupplierStatus.SUSPENDED)

        SupplierService.activate_supplier(supplier=supplier)
        supplier.refresh_from_db()
        self.assertEqual(supplier.status, SupplierStatus.ACTIVE)

        SupplierService.archive_supplier(supplier=supplier)
        supplier.refresh_from_db()
        self.assertEqual(supplier.status, SupplierStatus.ARCHIVED)

    def test_archived_is_terminal(self):
        supplier = make_supplier(self.tenant)
        SupplierService.archive_supplier(supplier=supplier)
        with self.assertRaises(ApplicationError):
            SupplierService.activate_supplier(supplier=supplier)


class SupplierAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()

    def _headers(self, tenant=None):
        return {"HTTP_X_TENANT_ID": str((tenant or self.tenant).public_id)}

    def test_create_supplier_via_api(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/suppliers/",
            {"name": "ABC Trading", "supplier_type": "wholesaler", "email": "sales@abc.example"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["code"], "SUP-0001")
        self.assertEqual(response.data["data"]["supplier_type"], "wholesaler")

    def test_update_supplier(self):
        supplier = make_supplier(self.tenant)
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/suppliers/{supplier.public_id}/", {"phone": "555-1234"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["phone"], "555-1234")

    def test_status_cannot_be_set_via_patch(self):
        """Only activate/deactivate/suspend/DELETE may change status —
        never a bare PATCH field edit (Development Rule 24's pattern,
        applied to Supplier)."""
        supplier = make_supplier(self.tenant)
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/suppliers/{supplier.public_id}/", {"status": "archived"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        supplier.refresh_from_db()
        self.assertEqual(supplier.status, SupplierStatus.ACTIVE)  # unchanged — silently ignored

    def test_delete_archives_not_hard_deletes(self):
        supplier = make_supplier(self.tenant)
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/suppliers/{supplier.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        supplier.refresh_from_db()
        self.assertEqual(supplier.status, SupplierStatus.ARCHIVED)

    def test_activate_deactivate_suspend_actions(self):
        supplier = make_supplier(self.tenant)
        self.client.force_authenticate(user=self.owner)

        response = self.client.post(f"/api/v1/suppliers/{supplier.public_id}/suspend/", **self._headers())
        self.assertEqual(response.data["data"]["status"], "suspended")

        response = self.client.post(f"/api/v1/suppliers/{supplier.public_id}/deactivate/", **self._headers())
        self.assertEqual(response.data["data"]["status"], "inactive")

        response = self.client.post(f"/api/v1/suppliers/{supplier.public_id}/activate/", **self._headers())
        self.assertEqual(response.data["data"]["status"], "active")

    def test_search_by_name_code_email(self):
        make_supplier(self.tenant, name="Nike Distribution", code="NIKE-1", email="orders@nike.example")
        make_supplier(self.tenant, name="Adidas Direct", code="ADI-1", email="orders@adidas.example")
        self.client.force_authenticate(user=self.owner)

        response = self.client.get("/api/v1/suppliers/?search=Nike", **self._headers())
        names = {row["name"] for row in response.data["results"]}
        self.assertEqual(names, {"Nike Distribution"})

        response = self.client.get("/api/v1/suppliers/?search=adidas.example", **self._headers())
        names = {row["name"] for row in response.data["results"]}
        self.assertEqual(names, {"Adidas Direct"})

    def test_filter_by_status_and_type(self):
        active = make_supplier(self.tenant, name="Active Co", supplier_type="manufacturer")
        suspended = make_supplier(self.tenant, name="Suspended Co", supplier_type="importer")
        SupplierService.suspend_supplier(supplier=suspended)

        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/suppliers/?status=suspended", **self._headers())
        names = {row["name"] for row in response.data["results"]}
        self.assertEqual(names, {"Suspended Co"})

        response = self.client.get("/api/v1/suppliers/?supplier_type=manufacturer", **self._headers())
        names = {row["name"] for row in response.data["results"]}
        self.assertEqual(names, {"Active Co"})

    def test_cross_tenant_supplier_not_visible(self):
        other_tenant, other_owner = make_tenant_with_owner()
        make_supplier(other_tenant, name="Foreign Supplier")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/suppliers/", **self._headers())
        names = {row["name"] for row in response.data["results"]}
        self.assertNotIn("Foreign Supplier", names)

    def test_cross_tenant_supplier_detail_404s(self):
        other_tenant, other_owner = make_tenant_with_owner()
        foreign_supplier = make_supplier(other_tenant, name="Foreign Supplier")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/suppliers/{foreign_supplier.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cross_tenant_supplier_cannot_be_modified(self):
        other_tenant, other_owner = make_tenant_with_owner()
        foreign_supplier = make_supplier(other_tenant, name="Foreign Supplier")
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/suppliers/{foreign_supplier.public_id}/", {"phone": "999"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

"""Phase 05 spec section 45 — WAREHOUSE TESTS (21-33)."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.branches.tests.factories import make_branch
from apps.warehouses.models import Warehouse

from .factories import make_tenant_with_owner_and_business, make_warehouse


class WarehouseAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_owner_and_business()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_21_create_warehouse(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/warehouses/", {"name": "Main Warehouse", "code": "MAIN"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertIsNone(response.data["data"]["branch_id"])

    def test_22_update_warehouse(self):
        wh = make_warehouse(self.business, code="MAIN")
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/warehouses/{wh.public_id}/", {"description": "Ground floor"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["description"], "Ground floor")

    def test_23_deactivate_warehouse(self):
        wh = make_warehouse(self.business, code="MAIN")
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/warehouses/{wh.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        wh.refresh_from_db()
        self.assertFalse(wh.is_active)

    def test_24_warehouse_code_unique_within_business(self):
        make_warehouse(self.business, code="MAIN")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/warehouses/", {"name": "Another Main", "code": "MAIN"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_25_same_warehouse_code_allowed_in_different_businesses(self):
        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        make_warehouse(self.business, code="MAIN")
        make_warehouse(other_business, code="MAIN")
        self.assertEqual(Warehouse.objects.filter(code="MAIN").count(), 2)

    def test_26_case_insensitive_warehouse_code_uniqueness(self):
        make_warehouse(self.business, code="MAIN")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/warehouses/", {"name": "main lowercase", "code": "main"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_27_warehouse_may_have_no_branch(self):
        wh = make_warehouse(self.business, code="CENTRAL")
        self.assertIsNone(wh.branch)

    def test_28_warehouse_may_belong_to_a_branch(self):
        branch = make_branch(self.business, code="KTM")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/warehouses/",
            {"name": "KTM Back Store", "code": "KTM-BACK", "branch_id": str(branch.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["branch_id"], str(branch.public_id))

    def test_29_branch_must_belong_to_same_business(self):
        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        foreign_branch = make_branch(other_business, code="FOREIGN")

        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/warehouses/",
            {"name": "Sneaky", "code": "SNEAKY", "branch_id": str(foreign_branch.public_id)},
            format="json",
            **self._headers(),
        )
        # The branch lookup itself is scoped to `business=<current business>`,
        # so a foreign branch's id simply doesn't resolve — 404, not 400,
        # and critically never silently succeeds.
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(Warehouse.objects.filter(code="SNEAKY").exists())

    def test_30_cross_business_branch_assignment_rejected_at_service_layer(self):
        """Defense in depth: even if a caller bypassed the view's lookup
        scoping and passed a real Branch instance from another business
        directly to the service, it must still be rejected."""
        from common.exceptions.exceptions import ApplicationError
        from apps.warehouses.services import WarehouseService

        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        foreign_branch = make_branch(other_business, code="FOREIGN2")

        with self.assertRaises(ApplicationError):
            WarehouseService.create_warehouse(business=self.business, name="X", code="X1", branch=foreign_branch)

    def test_31_only_one_default_warehouse_per_business(self):
        first = make_warehouse(self.business, name="A", code="A1")
        second = make_warehouse(self.business, name="B", code="B1", make_default=True)
        first.refresh_from_db()
        self.assertFalse(first.is_default)
        self.assertTrue(second.is_default)
        self.assertEqual(Warehouse.objects.filter(business=self.business, is_default=True).count(), 1)

    def test_32_changing_default_warehouse_is_atomic_via_api(self):
        first = make_warehouse(self.business, name="A", code="A1")
        second = make_warehouse(self.business, name="B", code="B1")
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/warehouses/{second.public_id}/", {"is_default": True}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        first.refresh_from_db()
        second.refresh_from_db()
        self.assertFalse(first.is_default)
        self.assertTrue(second.is_default)

    def test_33_tenant_a_cannot_access_tenant_b_warehouse(self):
        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        other_wh = make_warehouse(other_business, code="OTHERWH")

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/warehouses/{other_wh.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_filter_by_branch(self):
        branch = make_branch(self.business, code="KTM")
        in_branch = make_warehouse(self.business, name="In Branch", code="INBR", branch=branch)
        central = make_warehouse(self.business, name="Central", code="CENT")

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/warehouses/?branch={branch.public_id}", **self._headers())
        codes = {w["code"] for w in response.data["results"]}
        self.assertIn("INBR", codes)
        self.assertNotIn("CENT", codes)

    def test_cannot_assign_warehouse_to_inactive_branch(self):
        from common.exceptions.exceptions import ApplicationError
        from apps.warehouses.services import WarehouseService

        branch = make_branch(self.business, code="KTM")
        branch.is_active = False
        branch.save(update_fields=["is_active"])
        with self.assertRaises(ApplicationError):
            WarehouseService.create_warehouse(business=self.business, name="X", code="X2", branch=branch)

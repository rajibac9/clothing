"""Phase 05 spec section 45 — BRANCH TESTS (9-20)."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.branches.models import Branch
from apps.roles.tests.factories import add_member, make_user

from .factories import make_branch, make_tenant_with_owner_and_business


class BranchAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_owner_and_business()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_9_create_branch(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/branches/", {"name": "Kathmandu Branch", "code": "KTM"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["code"], "KTM")

    def test_10_update_branch(self):
        branch = make_branch(self.business, code="KTM")
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/branches/{branch.public_id}/", {"phone": "015551234"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["phone"], "015551234")

    def test_11_deactivate_branch(self):
        branch = make_branch(self.business, code="KTM")
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/branches/{branch.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        branch.refresh_from_db()
        self.assertFalse(branch.is_active)

    def test_12_reactivate_branch(self):
        branch = make_branch(self.business, code="KTM")
        branch.is_active = False
        branch.save(update_fields=["is_active"])
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/branches/{branch.public_id}/", {"is_active": True}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["data"]["is_active"])

    def test_13_branch_code_unique_within_business(self):
        make_branch(self.business, name="Kathmandu", code="KTM")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/branches/", {"name": "Another KTM", "code": "KTM"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_14_same_branch_code_allowed_in_different_businesses(self):
        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        make_branch(self.business, code="KTM")
        make_branch(other_business, code="KTM")
        self.assertEqual(Branch.objects.filter(code="KTM").count(), 2)

    def test_15_case_insensitive_branch_code_uniqueness(self):
        make_branch(self.business, code="KTM")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/branches/", {"name": "ktm lowercase", "code": "ktm"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_16_first_branch_becomes_default(self):
        branch = make_branch(self.business, code="KTM")
        self.assertTrue(branch.is_default)

    def test_17_only_one_default_branch_exists(self):
        first = make_branch(self.business, name="A", code="A1")
        second = make_branch(self.business, name="B", code="B1", make_default=True)
        first.refresh_from_db()
        self.assertFalse(first.is_default)
        self.assertTrue(second.is_default)
        self.assertEqual(Branch.objects.filter(business=self.business, is_default=True).count(), 1)

    def test_18_changing_default_branch_is_atomic_via_api(self):
        first = make_branch(self.business, name="A", code="A1")
        second = make_branch(self.business, name="B", code="B1")
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/branches/{second.public_id}/", {"is_default": True}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        first.refresh_from_db()
        second.refresh_from_db()
        self.assertFalse(first.is_default)
        self.assertTrue(second.is_default)

    def test_19_inactive_branch_cannot_be_set_default(self):
        from apps.branches.services import BranchService
        from common.exceptions.exceptions import ApplicationError

        branch = make_branch(self.business, code="KTM")
        branch.is_active = False
        branch.save(update_fields=["is_active"])
        with self.assertRaises(ApplicationError):
            BranchService.set_default_branch(business=self.business, branch=branch)

    def test_20_tenant_a_cannot_access_tenant_b_branch(self):
        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        other_branch = make_branch(other_business, code="OTHER")

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/branches/{other_branch.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_list_filters_by_is_active(self):
        active = make_branch(self.business, name="Active", code="ACT")
        inactive = make_branch(self.business, name="Inactive", code="INA")
        inactive.is_active = False
        inactive.save(update_fields=["is_active"])

        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/branches/?is_active=true", **self._headers())
        codes = {b["code"] for b in response.data["results"]}
        self.assertIn("ACT", codes)
        self.assertNotIn("INA", codes)

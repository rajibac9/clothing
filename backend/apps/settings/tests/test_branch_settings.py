"""Branch overrides — spec sections 62-63, 91."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.branches.services import BranchService

from .factories import make_tenant_with_business


class BranchSettingsOverrideAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.branch = BranchService.create_branch(business=self.business, name="Branch A", code="BR-A")

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_pos_settings_default_then_branch_override(self):
        self.client.force_authenticate(user=self.owner)
        default_response = self.client.get("/api/v1/settings/pos/", **self._headers())
        self.assertFalse(default_response.data["data"]["ask_customer"])

        override_response = self.client.patch(
            f"/api/v1/settings/pos/?branch={self.branch.public_id}", {"ask_customer": True}, format="json", **self._headers()
        )
        self.assertEqual(override_response.status_code, status.HTTP_200_OK)
        self.assertTrue(override_response.data["data"]["ask_customer"])

        # The tenant-wide default is untouched by the branch override.
        default_again = self.client.get("/api/v1/settings/pos/", **self._headers())
        self.assertFalse(default_again.data["data"]["ask_customer"])

        branch_read = self.client.get(f"/api/v1/settings/pos/?branch={self.branch.public_id}", **self._headers())
        self.assertTrue(branch_read.data["data"]["ask_customer"])

    def test_document_settings_branch_override(self):
        self.client.force_authenticate(user=self.owner)
        self.client.patch(
            f"/api/v1/settings/documents/?branch={self.branch.public_id}",
            {"receipt_footer_text": "Thank you for shopping at Branch A!"}, format="json", **self._headers(),
        )
        default_response = self.client.get("/api/v1/settings/documents/", **self._headers())
        self.assertEqual(default_response.data["data"]["receipt_footer_text"], "")

        branch_response = self.client.get(f"/api/v1/settings/documents/?branch={self.branch.public_id}", **self._headers())
        self.assertEqual(branch_response.data["data"]["receipt_footer_text"], "Thank you for shopping at Branch A!")

    def test_branch_from_another_tenant_rejected(self):
        from .factories import make_tenant_with_business as make_other

        other_tenant, other_owner, other_business = make_other()
        other_branch = BranchService.create_branch(business=other_business, name="Other Branch", code="OB")

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/settings/pos/?branch={other_branch.public_id}", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

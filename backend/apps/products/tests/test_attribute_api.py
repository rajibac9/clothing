"""Phase 06 spec section 71 — ATTRIBUTE TESTS (38-41)."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.products.services import AttributeService

from .factories import make_tenant_with_owner


class AttributeAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_38_create_attribute(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/attributes/",
            {"name": "Color", "data_type": "choice", "choices": ["Red", "Blue", "Black"]},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_39_update_attribute(self):
        attribute = AttributeService.create_attribute(tenant=self.tenant, name="RAM", data_type="number", unit_label="GB")
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/attributes/{attribute.public_id}/", {"is_filterable": True}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertTrue(response.data["data"]["is_filterable"])

    def test_40_attribute_data_type_validation(self):
        """A CHOICE attribute with no choices must be rejected."""
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/attributes/", {"name": "Bad Choice", "data_type": "choice"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_40b_non_choice_attribute_rejects_choices_list(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/attributes/",
            {"name": "Weight", "data_type": "number", "choices": ["heavy", "light"]},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_41_tenant_isolation(self):
        other_tenant, _ = make_tenant_with_owner()
        foreign_attribute = AttributeService.create_attribute(tenant=other_tenant, name="Foreign", data_type="text")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/attributes/{foreign_attribute.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

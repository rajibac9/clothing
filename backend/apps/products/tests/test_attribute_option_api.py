"""Direct CRUD tests for /api/v1/attribute-options/ (Phase 07 spec section 49)."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.products.models import AttributeOption
from apps.products.services import AttributeService

from .factories import make_tenant_with_owner


class AttributeOptionAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.attribute = AttributeService.create_attribute(
            tenant=self.tenant, name="Color", data_type="choice", choices=["Black"], is_variant_attribute=True
        )

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_create_option(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/attribute-options/",
            {"attribute_id": str(self.attribute.public_id), "value": "Black"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["code"], "black")

    def test_cannot_add_option_to_non_choice_attribute(self):
        number_attr = AttributeService.create_attribute(tenant=self.tenant, name="RAM", data_type="number")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/attribute-options/",
            {"attribute_id": str(number_attr.public_id), "value": "16GB"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_option_code_unique_per_attribute_case_insensitive(self):
        from apps.products.services import AttributeOptionService

        AttributeOptionService.create_option(attribute=self.attribute, value="Black")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/attribute-options/",
            {"attribute_id": str(self.attribute.public_id), "value": "black-again", "code": "black"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_same_option_code_allowed_on_different_attributes(self):
        from apps.products.services import AttributeOptionService

        other_attr = AttributeService.create_attribute(
            tenant=self.tenant, name="Finish", data_type="choice", choices=["Matte"], is_variant_attribute=True
        )
        AttributeOptionService.create_option(attribute=self.attribute, value="Matte", code="matte")
        AttributeOptionService.create_option(attribute=other_attr, value="Matte", code="matte")
        self.assertEqual(AttributeOption.objects.filter(code="matte").count(), 2)

    def test_deactivate_option(self):
        from apps.products.services import AttributeOptionService

        option = AttributeOptionService.create_option(attribute=self.attribute, value="Black")
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/attribute-options/{option.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        option.refresh_from_db()
        self.assertFalse(option.is_active)

    def test_cross_tenant_attribute_ownership_rejected(self):
        other_tenant, _ = make_tenant_with_owner()
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/attribute-options/",
            {"attribute_id": str(self.attribute.public_id), "value": "X"},
            format="json",
            HTTP_X_TENANT_ID=str(other_tenant.public_id),
        )
        # Cashier/owner isn't even a member of other_tenant.
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

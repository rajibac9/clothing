"""Phase 06 spec section 71 — BRAND TESTS (29-33)."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.products.models import Brand

from .factories import make_brand, make_tenant_with_owner, make_user
from apps.roles.tests.factories import add_member


class BrandAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_29_create_brand(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post("/api/v1/brands/", {"name": "Nike"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_30_update_brand(self):
        brand = make_brand(self.tenant)
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/brands/{brand.public_id}/", {"website": "https://samsung.example"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

    def test_31_deactivate_brand(self):
        brand = make_brand(self.tenant)
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/brands/{brand.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        brand.refresh_from_db()
        self.assertFalse(brand.is_active)

    def test_32_tenant_isolation(self):
        other_tenant, _ = make_tenant_with_owner()
        foreign_brand = make_brand(other_tenant, name="Foreign Brand")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/brands/{foreign_brand.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_33_slug_uniqueness(self):
        make_brand(self.tenant, name="Nike")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/brands/", {"name": "Another", "slug": "nike"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_same_brand_name_allowed_across_tenants(self):
        other_tenant, _ = make_tenant_with_owner()
        make_brand(self.tenant, name="Nike")
        make_brand(other_tenant, name="Nike")
        self.assertEqual(Brand.objects.filter(name="Nike").count(), 2)

    def test_non_owner_cannot_create_brand(self):
        employee = make_user("brand_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        self.client.force_authenticate(user=employee)
        response = self.client.post("/api/v1/brands/", {"name": "Denied"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

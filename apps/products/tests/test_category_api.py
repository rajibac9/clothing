"""Phase 06 spec section 71 — CATEGORY TESTS (21-28)."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.products.models import Category
from apps.products.services import CategoryService
from common.exceptions.exceptions import ApplicationError

from .factories import make_category, make_tenant_with_owner


class CategoryAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_21_create_category(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post("/api/v1/categories/", {"name": "Electronics"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["slug"], "electronics")

    def test_22_create_child_category(self):
        parent = make_category(self.tenant, name="Electronics")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/categories/",
            {"name": "Mobile Phones", "parent_id": str(parent.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["parent_id"], str(parent.public_id))

    def test_23_multi_level_category_tree_works(self):
        clothing = make_category(self.tenant, name="Clothing")
        mens = CategoryService.create_category(tenant=self.tenant, name="Men's Clothing", parent=clothing)
        tshirts = CategoryService.create_category(tenant=self.tenant, name="T-Shirts", parent=mens)
        self.assertEqual(tshirts.parent.parent_id, clothing.id)

    def test_24_self_parent_rejected(self):
        category = make_category(self.tenant)
        category.parent = category
        with self.assertRaises(Exception):
            category.full_clean()

    def test_25_circular_hierarchy_rejected(self):
        from django.core.exceptions import ValidationError

        a = make_category(self.tenant, name="A")
        b = CategoryService.create_category(tenant=self.tenant, name="B", parent=a)
        c = CategoryService.create_category(tenant=self.tenant, name="C", parent=b)
        # Raised by Category.clean() via full_clean() — the API layer's
        # global exception handler turns this into a clean 400 (see
        # test_25b below for that path); called directly here it's
        # Django's own ValidationError, not the service's ApplicationError.
        with self.assertRaises(ValidationError):
            CategoryService.update_category(category=a, parent=c)

    def test_25b_circular_hierarchy_rejected_via_api(self):
        a = make_category(self.tenant, name="A2")
        b = CategoryService.create_category(tenant=self.tenant, name="B2", parent=a)
        c = CategoryService.create_category(tenant=self.tenant, name="C2", parent=b)
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/categories/{a.public_id}/",
            {"parent_id": str(c.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_26_cross_tenant_parent_rejected(self):
        other_tenant, _ = make_tenant_with_owner()
        foreign_parent = make_category(other_tenant, name="Foreign")
        with self.assertRaises(ApplicationError):
            CategoryService.create_category(tenant=self.tenant, name="Sneaky", parent=foreign_parent)

    def test_27_category_slug_uniqueness(self):
        make_category(self.tenant, name="Electronics")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/categories/", {"name": "Something", "slug": "electronics"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_28_category_deactivation_works(self):
        category = make_category(self.tenant)
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/categories/{category.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        category.refresh_from_db()
        self.assertFalse(category.is_active)

    def test_same_slug_allowed_in_different_tenants(self):
        other_tenant, _ = make_tenant_with_owner()
        make_category(self.tenant, name="Electronics")
        make_category(other_tenant, name="Electronics")
        self.assertEqual(Category.objects.filter(slug="electronics").count(), 2)

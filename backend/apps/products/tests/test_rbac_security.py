"""Phase 06 spec section 71 — RBAC TESTS (47-50) and SECURITY TESTS (51-58)."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.products.services import AttributeService, CategoryService
from apps.roles.tests.factories import add_member

from .factories import make_brand, make_category, make_product, make_tenant_with_owner, make_unit, make_user


class ProductRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_47_user_without_product_permission_is_denied(self):
        employee = make_user("rbac_no_perm")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        self.client.force_authenticate(user=employee)
        response = self.client.post("/api/v1/products/", {"name": "X", "sku": "X1"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_48_authorized_product_manager_allowed(self):
        manager = make_user("rbac_manager")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        self.client.force_authenticate(user=manager)
        response = self.client.post("/api/v1/products/", {"name": "X", "sku": "X2"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_49_cashier_cannot_modify_products_without_permission(self):
        cashier = make_user("rbac_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        product = make_product(self.tenant, sku="X3")

        self.client.force_authenticate(user=cashier)
        view_response = self.client.get(f"/api/v1/products/{product.public_id}/", **self._headers())
        self.assertEqual(view_response.status_code, status.HTTP_200_OK)  # Cashier CAN view

        update_response = self.client.patch(
            f"/api/v1/products/{product.public_id}/", {"name": "Hacked"}, format="json", **self._headers()
        )
        self.assertEqual(update_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_50_cost_price_hidden_from_unauthorized_user(self):
        from decimal import Decimal

        product = make_product(self.tenant, sku="X4", cost_price=Decimal("42.00"))
        employee = make_user("rbac_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        self.client.force_authenticate(user=employee)
        response = self.client.get(f"/api/v1/products/{product.public_id}/", **self._headers())
        self.assertNotIn("cost_price", response.data["data"])


class ProductSecurityTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.other_tenant, self.other_owner = make_tenant_with_owner()

    def _headers(self, tenant=None):
        return {"HTTP_X_TENANT_ID": str((tenant or self.tenant).public_id)}

    def test_51_tenant_a_cannot_access_tenant_b_product(self):
        foreign_product = make_product(self.other_tenant, sku="FOREIGN-1")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/products/{foreign_product.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_52_tenant_a_cannot_modify_tenant_b_product(self):
        foreign_product = make_product(self.other_tenant, sku="FOREIGN-2")
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/products/{foreign_product.public_id}/", {"name": "Hijacked"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        foreign_product.refresh_from_db()
        self.assertNotEqual(foreign_product.name, "Hijacked")

    def test_53_tenant_a_cannot_delete_tenant_b_product(self):
        foreign_product = make_product(self.other_tenant, sku="FOREIGN-3", status="active")
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/products/{foreign_product.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        foreign_product.refresh_from_db()
        self.assertEqual(foreign_product.status, "active")

    def test_54_cross_tenant_category_assignment_rejected(self):
        foreign_category = make_category(self.other_tenant, name="Foreign")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/",
            {"name": "X", "sku": "SEC-1", "category_id": str(foreign_category.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_55_cross_tenant_brand_assignment_rejected(self):
        foreign_brand = make_brand(self.other_tenant, name="Foreign")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/",
            {"name": "X", "sku": "SEC-2", "brand_id": str(foreign_brand.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_56_cross_tenant_unit_assignment_rejected(self):
        foreign_unit = make_unit(self.other_tenant, code="FOREIGNU2")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/",
            {"name": "X", "sku": "SEC-3", "unit_id": str(foreign_unit.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_57_cross_tenant_attribute_assignment_rejected(self):
        foreign_attribute = AttributeService.create_attribute(tenant=self.other_tenant, name="Foreign", data_type="text")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/",
            {
                "name": "X",
                "sku": "SEC-4",
                "attributes": [{"attribute_code": foreign_attribute.code, "value": "whatever"}],
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_58_tenant_a_cannot_use_tenant_b_category_as_parent(self):
        foreign_parent = make_category(self.other_tenant, name="Foreign Parent")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/categories/",
            {"name": "Sneaky Child", "parent_id": str(foreign_parent.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_switching_tenant_header_to_foreign_tenant_is_denied(self):
        """Tenant A user changes the X-Tenant-ID header to Tenant B -> DENIED."""
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/products/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class ProductAttributeValueTests(APITestCase):
    """Exercises the attribute-value nested input on product create/update
    (Phase 06 spec sections 37-39) end to end."""

    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.color = AttributeService.create_attribute(
            tenant=self.tenant, name="Color", data_type="choice", choices=["Red", "Blue"]
        )
        self.ram = AttributeService.create_attribute(tenant=self.tenant, name="RAM", data_type="number", unit_label="GB")

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_create_product_with_attribute_values(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/",
            {
                "name": "Phone",
                "sku": "ATTR-001",
                "attributes": [
                    {"attribute_code": "color", "value": "Red"},
                    {"attribute_code": "ram", "value": 16},
                ],
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        values = {a["attribute_code"]: a["value"] for a in response.data["data"]["attributes"]}
        self.assertEqual(values["color"], "Red")
        self.assertEqual(float(values["ram"]), 16.0)

    def test_invalid_choice_value_rejected(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/",
            {"name": "Phone", "sku": "ATTR-002", "attributes": [{"attribute_code": "color", "value": "Purple"}]},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

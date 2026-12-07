"""Phase 09 spec sections 24, 31-32, 49 — tenant isolation, RBAC
enforcement, and supplier-cost data protection."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.tests.factories import add_member, make_user

from .factories import make_product, make_supplier, make_supplier_product, make_tenant_with_owner


class SupplierCostVisibilityTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.supplier = make_supplier(self.tenant)
        self.product = make_product(self.tenant, sku="COST-1")
        self.supplier_product = make_supplier_product(
            self.tenant, self.supplier, product=self.product, unit_cost=Decimal("9.99"), currency="USD"
        )

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_owner_sees_supplier_cost(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/supplier-products/{self.supplier_product.public_id}/", **self._headers())
        self.assertEqual(response.data["data"]["unit_cost"], "9.9900")

    def test_cashier_cannot_see_supplier_cost(self):
        cashier = make_user("supplier_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        # Cashier has no suppliers.product.view at all in the seeded
        # catalog, so this 403s before cost visibility is even reached —
        # confirming least-privilege-by-default holds for this new module.
        response = self.client.get(f"/api/v1/supplier-products/{self.supplier_product.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_store_manager_sees_cost_but_limited_viewer_does_not(self):
        manager = make_user("supplier_manager")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        self.client.force_authenticate(user=manager)
        response = self.client.get(f"/api/v1/supplier-products/{self.supplier_product.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("unit_cost", response.data["data"])

        # A custom role with product view but NOT cost view sees the
        # relationship without its commercially sensitive fields.
        from apps.roles.services import RoleService
        from apps.roles.tests.factories import assign_role_obj
        from apps.tenants.models import TenantMembership

        limited_role = RoleService.create_custom_role(
            tenant=self.tenant,
            name="Limited Viewer",
            permission_codes=["suppliers.product.view", "suppliers.supplier.view"],
        )
        limited_user = make_user("limited_viewer")
        add_member(self.tenant, limited_user, role_codes=[])

        membership = TenantMembership.objects.get(tenant=self.tenant, user=limited_user)
        assign_role_obj(membership, limited_role)

        self.client.force_authenticate(user=limited_user)
        response = self.client.get(f"/api/v1/supplier-products/{self.supplier_product.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("unit_cost", response.data["data"])
        self.assertNotIn("currency", response.data["data"])

    def test_nested_product_suppliers_also_hides_cost(self):
        limited = make_user("nested_limited_viewer")
        add_member(self.tenant, limited, role_codes=["EMPLOYEE"])
        # Grant only suppliers.product.view via a custom role, no cost.
        from apps.roles.services import RoleService
        from apps.roles.tests.factories import assign_role_obj
        from apps.tenants.models import TenantMembership

        role = RoleService.create_custom_role(
            tenant=self.tenant, name="Product Viewer", permission_codes=["products.product.view", "suppliers.product.view"]
        )
        membership = TenantMembership.objects.get(tenant=self.tenant, user=limited)
        assign_role_obj(membership, role)

        self.client.force_authenticate(user=limited)
        response = self.client.get(f"/api/v1/products/{self.product.public_id}/suppliers/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("unit_cost", response.data["results"][0])


class SupplierTenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.other_tenant, self.other_owner = make_tenant_with_owner()
        self.product = make_product(self.tenant, sku="ISO-1")
        self.other_product = make_product(self.other_tenant, sku="ISO-OTHER-1")
        self.supplier = make_supplier(self.tenant)
        self.other_supplier = make_supplier(self.other_tenant, name="Other Tenant Supplier")

    def _headers(self, tenant):
        return {"HTTP_X_TENANT_ID": str(tenant.public_id)}

    def test_cannot_link_own_supplier_to_foreign_product(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/supplier-products/",
            {"supplier_id": str(self.supplier.public_id), "product_id": str(self.other_product.public_id)},
            format="json",
            **self._headers(self.tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_link_foreign_supplier_to_own_product(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/supplier-products/",
            {"supplier_id": str(self.other_supplier.public_id), "product_id": str(self.product.public_id)},
            format="json",
            **self._headers(self.tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_supplier_products_are_tenant_scoped(self):
        make_supplier_product(self.tenant, self.supplier, product=self.product)
        make_supplier_product(self.other_tenant, self.other_supplier, product=self.other_product)

        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/supplier-products/", **self._headers(self.tenant))
        self.assertEqual(response.data["count"], 1)


class SupplierRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.supplier = make_supplier(self.tenant)
        self.product = make_product(self.tenant, sku="RBAC-SUP-1")
        self.unprivileged = make_user("unpriv_supplier_user")
        add_member(self.tenant, self.unprivileged, role_codes=["EMPLOYEE"])

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_unauthorized_user_cannot_create_supplier(self):
        self.client.force_authenticate(user=self.unprivileged)
        response = self.client.post(
            "/api/v1/suppliers/", {"name": "Sneaky Co"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unauthorized_user_cannot_modify_supplier(self):
        self.client.force_authenticate(user=self.unprivileged)
        response = self.client.patch(
            f"/api/v1/suppliers/{self.supplier.public_id}/", {"phone": "000"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unauthorized_user_cannot_create_supplier_product(self):
        self.client.force_authenticate(user=self.unprivileged)
        response = self.client.post(
            "/api/v1/supplier-products/",
            {"supplier_id": str(self.supplier.public_id), "product_id": str(self.product.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unauthorized_user_cannot_change_preferred_supplier(self):
        supplier_product = make_supplier_product(self.tenant, self.supplier, product=self.product)
        self.client.force_authenticate(user=self.unprivileged)
        response = self.client.patch(
            f"/api/v1/supplier-products/{supplier_product.public_id}/",
            {"is_preferred": True},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unauthorized_user_cannot_add_contact(self):
        self.client.force_authenticate(user=self.unprivileged)
        response = self.client.post(
            f"/api/v1/suppliers/{self.supplier.public_id}/contacts/",
            {"first_name": "Sneaky"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

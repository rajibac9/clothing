"""Phase 07 spec section 76 — SEARCH (40-42), TENANT SECURITY (43-48), RBAC (49-53)."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.tests.factories import add_member

from .factories import make_product, make_tenant_with_owner, make_user
from .variant_factories import make_variant, make_variant_attribute


class VariantSearchTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.product = make_product(self.tenant, name="Classic T-Shirt", sku="TSH-BASE")

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_40_sku_search_works(self):
        color, options = make_variant_attribute(self.tenant, "Color40", ["Black", "White"])
        make_variant(self.product, sku="TSH-BLK-M", attribute_pairs=[(color, options["Black"])])
        make_variant(self.product, sku="TSH-WHT-M", attribute_pairs=[(color, options["White"])])
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/variants/?search=BLK", **self._headers())
        skus = {v["sku"] for v in response.data["results"]}
        self.assertEqual(skus, {"TSH-BLK-M"})

    def test_41_barcode_search_works(self):
        make_variant(self.product, sku="TSH-BC-1", barcode="5551112223334")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/variants/?search=5551112223334", **self._headers())
        skus = {v["sku"] for v in response.data["results"]}
        self.assertEqual(skus, {"TSH-BC-1"})

    def test_42_product_name_variant_search_works(self):
        make_variant(self.product, sku="TSH-NAME-1")
        other_product = make_product(self.tenant, name="Office Chair", sku="CHAIR-BASE")
        make_variant(other_product, sku="CHAIR-VAR-1")

        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/variants/?search=Classic", **self._headers())
        skus = {v["sku"] for v in response.data["results"]}
        self.assertEqual(skus, {"TSH-NAME-1"})

    def test_filter_by_product(self):
        make_variant(self.product, sku="FILT-V-1")
        other_product = make_product(self.tenant, sku="OTHER-BASE-F")
        make_variant(other_product, sku="FILT-V-2")

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/variants/?product={self.product.public_id}", **self._headers())
        skus = {v["sku"] for v in response.data["results"]}
        self.assertEqual(skus, {"FILT-V-1"})

    def test_nested_product_variants_listing(self):
        color, options = make_variant_attribute(self.tenant, "ColorNested", ["Black", "White"])
        make_variant(self.product, sku="NESTED-1", attribute_pairs=[(color, options["Black"])])
        make_variant(self.product, sku="NESTED-2", attribute_pairs=[(color, options["White"])])
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/products/{self.product.public_id}/variants/", **self._headers())
        self.assertEqual(response.data["count"], 2)

    def test_pagination(self):
        color, options = make_variant_attribute(self.tenant, "ColorPage", ["Red", "Green", "Blue"])
        for i, label in enumerate(["Red", "Green", "Blue"]):
            make_variant(self.product, sku=f"PAGE-V-{i}", attribute_pairs=[(color, options[label])])
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/variants/", **self._headers())
        self.assertIn("count", response.data)
        self.assertIn("results", response.data)


class VariantTenantSecurityTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.other_tenant, self.other_owner = make_tenant_with_owner()
        self.product = make_product(self.tenant, sku="SEC-BASE")
        self.other_product = make_product(self.other_tenant, sku="SEC-OTHER-BASE")

    def _headers(self, tenant=None):
        return {"HTTP_X_TENANT_ID": str((tenant or self.tenant).public_id)}

    def test_43_tenant_a_cannot_view_tenant_b_variant(self):
        foreign_variant = make_variant(self.other_product, sku="FOREIGN-V-1")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/variants/{foreign_variant.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_44_tenant_a_cannot_update_tenant_b_variant(self):
        foreign_variant = make_variant(self.other_product, sku="FOREIGN-V-2")
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/variants/{foreign_variant.public_id}/", {"sku": "HIJACKED"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        foreign_variant.refresh_from_db()
        self.assertNotEqual(foreign_variant.sku, "HIJACKED")

    def test_45_tenant_a_cannot_delete_tenant_b_variant(self):
        foreign_variant = make_variant(self.other_product, sku="FOREIGN-V-3", status="active")
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/variants/{foreign_variant.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        foreign_variant.refresh_from_db()
        self.assertEqual(foreign_variant.status, "active")

    def test_46_tenant_a_cannot_use_tenant_b_product(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/variants/",
            {"product_id": str(self.other_product.public_id), "sku": "INTRUDER-1"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_47_tenant_a_cannot_use_tenant_b_attribute(self):
        foreign_attr, foreign_opts = make_variant_attribute(self.other_tenant, "ForeignAttr", ["X"])
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/variants/",
            {
                "product_id": str(self.product.public_id),
                "sku": "INTRUDER-2",
                "attributes": [{"attribute_code": foreign_attr.code, "option_code": "x"}],
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_48_tenant_a_cannot_use_tenant_b_attribute_option(self):
        """Same tenant would have its own identically-coded attribute in
        a realistic attack, but even the simpler case (attribute doesn't
        exist locally at all) must 404, not leak the foreign option."""
        own_attr, own_opts = make_variant_attribute(self.tenant, "Color", ["Black"])
        foreign_attr, foreign_opts = make_variant_attribute(self.other_tenant, "Color", ["Purple"])

        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/variants/",
            {
                "product_id": str(self.product.public_id),
                "sku": "INTRUDER-3",
                "attributes": [{"attribute_code": "color", "option_code": "purple"}],
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class VariantRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.product = make_product(self.tenant, sku="RBAC-BASE")

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_49_unauthorized_user_cannot_create_variant(self):
        employee = make_user("variant_rbac_employee")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        self.client.force_authenticate(user=employee)
        response = self.client.post(
            "/api/v1/variants/",
            {"product_id": str(self.product.public_id), "sku": "DENIED-1"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_50_unauthorized_user_cannot_update_variant(self):
        variant = make_variant(self.product, sku="DENIED-2")
        employee = make_user("variant_rbac_employee2")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        self.client.force_authenticate(user=employee)
        response = self.client.patch(
            f"/api/v1/variants/{variant.public_id}/", {"sku": "STILL-DENIED"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_51_unauthorized_user_cannot_delete_variant(self):
        variant = make_variant(self.product, sku="DENIED-3", status="active")
        employee = make_user("variant_rbac_employee3")
        add_member(self.tenant, employee, role_codes=["EMPLOYEE"])
        self.client.force_authenticate(user=employee)
        response = self.client.delete(f"/api/v1/variants/{variant.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_52_authorized_user_can_manage_variant(self):
        manager = make_user("variant_rbac_manager")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        self.client.force_authenticate(user=manager)
        response = self.client.post(
            "/api/v1/variants/",
            {"product_id": str(self.product.public_id), "sku": "ALLOWED-1"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_53_cashier_cannot_see_cost_price_without_permission(self):
        from decimal import Decimal

        variant = make_variant(self.product, sku="RBAC-COST-1", cost_price=Decimal("77.00"))
        cashier = make_user("variant_rbac_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.get(f"/api/v1/variants/{variant.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("cost_price", response.data["data"])

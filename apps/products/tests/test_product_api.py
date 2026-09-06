"""Phase 06 spec section 71 — PRODUCT TESTS (1-20)."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.products.models import Product
from apps.roles.tests.factories import add_member

from .factories import make_brand, make_category, make_product, make_tenant_with_owner, make_unit, make_user


class ProductAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_1_create_product(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/", {"name": "Galaxy Phone", "sku": "gxy-001"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["sku"], "GXY-001")  # normalized uppercase

    def test_2_read_product(self):
        product = make_product(self.tenant, sku="READ-001")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/products/{product.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["sku"], "READ-001")

    def test_3_update_product(self):
        product = make_product(self.tenant, sku="UPD-001")
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/products/{product.public_id}/", {"selling_price": "19.99"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["selling_price"], "19.9900")

    def test_4_archive_product(self):
        product = make_product(self.tenant, sku="ARCH-001", status="active")
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/products/{product.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        product.refresh_from_db()
        self.assertEqual(product.status, "archived")

    def test_5_activate_product(self):
        product = make_product(self.tenant, sku="ACT-001")  # DRAFT by default
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(f"/api/v1/products/{product.public_id}/activate/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["status"], "active")

    def test_6_product_sku_uniqueness(self):
        make_product(self.tenant, sku="DUP-001")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/", {"name": "Another", "sku": "DUP-001"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_7_sku_case_normalization_prevents_duplicate(self):
        make_product(self.tenant, sku="CaseTest-001")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/", {"name": "Another", "sku": "casetest-001"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_8_barcode_uniqueness(self):
        make_product(self.tenant, sku="BC-001", barcode="1234567890123")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/",
            {"name": "Another", "sku": "BC-002", "barcode": "1234567890123"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_9_barcode_leading_zeros_preserved(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/",
            {"name": "Zero Barcode", "sku": "ZERO-001", "barcode": "001234567890"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        product = Product.objects.get(sku="ZERO-001")
        self.assertEqual(product.barcode, "001234567890")

    def test_10_product_can_have_no_brand(self):
        product = make_product(self.tenant, sku="NB-001")
        self.assertIsNone(product.brand)

    def test_11_product_can_have_a_brand(self):
        brand = make_brand(self.tenant)
        product = make_product(self.tenant, sku="WB-001", brand=brand)
        self.assertEqual(product.brand_id, brand.id)

    def test_12_product_can_have_category(self):
        category = make_category(self.tenant)
        product = make_product(self.tenant, sku="WC-001", category=category)
        self.assertEqual(product.category_id, category.id)

    def test_13_product_cannot_use_another_tenant_category(self):
        other_tenant, _ = make_tenant_with_owner()
        foreign_category = make_category(other_tenant, name="Foreign")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/",
            {"name": "Sneaky", "sku": "SNEAK-001", "category_id": str(foreign_category.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_14_product_cannot_use_another_tenant_brand(self):
        other_tenant, _ = make_tenant_with_owner()
        foreign_brand = make_brand(other_tenant, name="Foreign")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/",
            {"name": "Sneaky", "sku": "SNEAK-002", "brand_id": str(foreign_brand.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_15_product_cannot_use_another_tenant_unit(self):
        other_tenant, _ = make_tenant_with_owner()
        foreign_unit = make_unit(other_tenant, code="UNIQUE-UNIT")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/",
            {"name": "Sneaky", "sku": "SNEAK-003", "unit_id": str(foreign_unit.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_16_negative_price_rejected(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/",
            {"name": "Bad Price", "sku": "NEG-001", "selling_price": "-5.00"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_16b_selling_price_below_cost_price_is_allowed(self):
        """Phase 06 spec section 66: some businesses intentionally sell
        below cost — this must NOT be rejected."""
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/products/",
            {"name": "Loss Leader", "sku": "LOSS-001", "cost_price": "100.00", "selling_price": "50.00"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_17_cost_price_visibility_protected(self):
        product = make_product(self.tenant, sku="COST-001", cost_price=Decimal("50.00"))
        cashier_user = make_user("cost_cashier")
        add_member(self.tenant, cashier_user, role_codes=["CASHIER"])

        self.client.force_authenticate(user=cashier_user)
        response = self.client.get(f"/api/v1/products/{product.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("cost_price", response.data["data"])

        self.client.force_authenticate(user=self.owner)
        owner_response = self.client.get(f"/api/v1/products/{product.public_id}/", **self._headers())
        self.assertIn("cost_price", owner_response.data["data"])

    def test_18_product_search_works(self):
        make_product(self.tenant, name="Red Shirt", sku="SEARCH-SHIRT")
        make_product(self.tenant, name="Blue Pants", sku="SEARCH-PANTS")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/products/?search=shirt", **self._headers())
        names = {p["name"] for p in response.data["results"]}
        self.assertIn("Red Shirt", names)
        self.assertNotIn("Blue Pants", names)

    def test_19_product_filtering_works(self):
        category = make_category(self.tenant)
        make_product(self.tenant, sku="FILT-001", category=category)
        make_product(self.tenant, sku="FILT-002")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/products/?category={category.public_id}", **self._headers())
        skus = {p["sku"] for p in response.data["results"]}
        self.assertEqual(skus, {"FILT-001"})

    def test_20_product_pagination_works(self):
        for i in range(3):
            make_product(self.tenant, sku=f"PAGE-{i}")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/products/", **self._headers())
        self.assertIn("count", response.data)
        self.assertIn("results", response.data)

"""Phase 07 spec section 76 — BASIC (1-7), SKU (8-11), BARCODE (12-14), PRICING (15-20)."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.products.models import ProductVariant

from .factories import make_product, make_tenant_with_owner
from .variant_factories import make_variant


class VariantBasicAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.product = make_product(self.tenant, sku="BASE-001")

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_1_create_variant(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/variants/",
            {"product_id": str(self.product.public_id), "sku": "base-001-blk"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["sku"], "BASE-001-BLK")

    def test_2_read_variant(self):
        variant = make_variant(self.product, sku="READ-VAR-1")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/variants/{variant.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["sku"], "READ-VAR-1")

    def test_3_update_variant(self):
        variant = make_variant(self.product, sku="UPD-VAR-1")
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/variants/{variant.public_id}/", {"selling_price": "25.00"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["selling_price"], "25.0000")

    def test_4_archive_variant(self):
        variant = make_variant(self.product, sku="ARCH-VAR-1", status="active")
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/variants/{variant.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        variant.refresh_from_db()
        self.assertEqual(variant.status, "archived")

    def test_5_activate_variant(self):
        variant = make_variant(self.product, sku="ACT-VAR-1")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(f"/api/v1/variants/{variant.public_id}/activate/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["status"], "active")

    def test_6_variant_belongs_to_product(self):
        variant = make_variant(self.product, sku="BELONG-1")
        self.assertEqual(variant.product_id, self.product.id)

    def test_7_variant_cannot_move_across_products(self):
        """No `product` field exists on the update serializer at all —
        attempting to send one is simply ignored."""
        other_product = make_product(self.tenant, sku="OTHER-BASE")
        variant = make_variant(self.product, sku="NOMOVE-1")
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/variants/{variant.public_id}/",
            {"product_id": str(other_product.public_id), "sku": "NOMOVE-1-RENAMED"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        variant.refresh_from_db()
        self.assertEqual(variant.product_id, self.product.id)

    def test_8_variant_sku_unique(self):
        make_variant(self.product, sku="DUP-VAR")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/variants/",
            {"product_id": str(self.product.public_id), "sku": "DUP-VAR"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_9_variant_sku_case_insensitive(self):
        make_variant(self.product, sku="CaseVar-001")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/variants/",
            {"product_id": str(self.product.public_id), "sku": "casevar-001"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_10_same_sku_allowed_in_different_tenants(self):
        other_tenant, _ = make_tenant_with_owner()
        other_product = make_product(other_tenant, sku="OTHER-BASE-2")
        make_variant(self.product, sku="SHARED-SKU")
        make_variant(other_product, sku="SHARED-SKU")
        self.assertEqual(ProductVariant.objects.filter(sku="SHARED-SKU").count(), 2)

    def test_11_product_and_variant_sku_conflicts_handled(self):
        """A variant cannot claim a SKU already used by ANY product
        (or vice versa) in the same tenant — one shared namespace."""
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/variants/",
            {"product_id": str(self.product.public_id), "sku": "BASE-001"},  # same as self.product's own SKU
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_12_variant_barcode_unique(self):
        make_variant(self.product, sku="BC-VAR-1", barcode="9990001112223")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/variants/",
            {"product_id": str(self.product.public_id), "sku": "BC-VAR-2", "barcode": "9990001112223"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_13_same_barcode_allowed_in_different_tenants(self):
        other_tenant, _ = make_tenant_with_owner()
        other_product = make_product(other_tenant, sku="OTHER-BASE-3")
        make_variant(self.product, sku="BCX-1", barcode="7778889990001")
        make_variant(other_product, sku="BCX-2", barcode="7778889990001")
        self.assertEqual(ProductVariant.objects.filter(barcode="7778889990001").count(), 2)

    def test_14_leading_zeros_preserved(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/variants/",
            {"product_id": str(self.product.public_id), "sku": "ZERO-VAR", "barcode": "000111222333"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        variant = ProductVariant.objects.get(sku="ZERO-VAR")
        self.assertEqual(variant.barcode, "000111222333")

    def test_15_variant_price_override_works(self):
        variant = make_variant(self.product, sku="PRICE-1", selling_price=Decimal("1200.00"))
        self.assertEqual(variant.effective_selling_price, Decimal("1200.00"))

    def test_16_product_price_fallback_works(self):
        from apps.products.services import ProductService

        ProductService.update_product(product=self.product, selling_price=Decimal("1000.00"))
        variant = make_variant(self.product, sku="PRICE-2")  # selling_price left NULL
        self.assertIsNone(variant.selling_price)
        self.assertEqual(variant.effective_selling_price, Decimal("1000.00"))

    def test_17_compare_at_price_override_works(self):
        variant = make_variant(self.product, sku="CMP-1", compare_at_price=Decimal("1500.00"))
        self.assertEqual(variant.effective_compare_at_price, Decimal("1500.00"))

    def test_18_cost_price_override_works(self):
        variant = make_variant(self.product, sku="COST-VAR-1", cost_price=Decimal("80000.00"))
        self.assertEqual(variant.effective_cost_price, Decimal("80000.00"))

    def test_19_negative_price_rejected(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/variants/",
            {"product_id": str(self.product.public_id), "sku": "NEG-VAR", "selling_price": "-1.00"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_20_cost_price_protected_by_rbac(self):
        from apps.roles.tests.factories import add_member

        from .factories import make_user

        variant = make_variant(self.product, sku="COST-PROT-1", cost_price=Decimal("500.00"))
        cashier = make_user("variant_cost_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.get(f"/api/v1/variants/{variant.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("cost_price", response.data["data"])
        self.assertNotIn("effective_cost_price", response.data["data"])

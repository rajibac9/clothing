"""
Phase A — Tests for 4.3 Barcode Generation & Printable Label PDF/JSON Endpoints.
"""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.products.services import AttributeService, ProductVariantService
from apps.warehouses.tests.factories import make_tenant_with_owner_and_business

from .factories import make_product


class PhaseABarcodeLabelsTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_owner_and_business()
        self.product = make_product(
            self.tenant,
            name="Silk Party Saree",
            sku="SAREE-500",
            selling_price=Decimal("4500.0000"),
            cost_price=Decimal("2800.0000"),
        )
        seeded = AttributeService.seed_retail_presets(tenant=self.tenant)
        size_attr = next(a for a in seeded if a.code == "size")
        color_attr = next(a for a in seeded if a.code == "color")
        free_size = size_attr.options.get(code="free-size")
        maroon = color_attr.options.get(code="maroon")
        navy = color_attr.options.get(code="navy")

        self.v1 = ProductVariantService.create_variant(
            product=self.product,
            sku="SAREE-500-MAROON",
            attribute_pairs=[(size_attr, free_size), (color_attr, maroon)],
        )
        self.v2 = ProductVariantService.create_variant(
            product=self.product,
            sku="SAREE-500-NAVY",
            attribute_pairs=[(size_attr, free_size), (color_attr, navy)],
        )

    def _headers(self, tenant=None):
        t = tenant or self.tenant
        return {"HTTP_X_TENANT_ID": str(t.public_id)}

    def test_generate_missing_barcodes_assigns_unique_codes(self):
        self.assertEqual(self.v1.barcode, "")
        self.assertEqual(self.v2.barcode, "")

        self.client.force_authenticate(user=self.owner)
        res = self.client.post(
            f"/api/v1/products/{self.product.public_id}/generate-barcodes/",
            {},
            format="json",
            **self._headers(),
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual(res.data["data"]["updated_variants_count"], 2)

        self.v1.refresh_from_db()
        self.v2.refresh_from_db()
        self.assertEqual(len(self.v1.barcode), 13)
        self.assertEqual(len(self.v2.barcode), 13)
        self.assertNotEqual(self.v1.barcode, self.v2.barcode)

    def test_barcode_labels_json_preview_and_pdf_templates(self):
        self.client.force_authenticate(user=self.owner)
        payload = {
            "items": [
                {"variant_id": str(self.v1.public_id), "quantity": 3},
                {"variant_id": str(self.v2.public_id), "quantity": 2},
            ],
            "template": "thermal_50x25",
            "output_format": "json",
            "include_store_name": True,
            "include_price": True,
            "include_sku": True,
            "include_attributes": True,
            "auto_assign_missing": True,
        }
        json_res = self.client.post("/api/v1/variants/barcode-labels/", payload, format="json", **self._headers())
        self.assertEqual(json_res.status_code, status.HTTP_200_OK, json_res.data)
        self.assertEqual(json_res.data["data"]["total_labels"], 5)
        self.assertEqual(len(json_res.data["data"]["items"]), 2)

        # Verify PDF output for both thermal roll and A4 sheet templates
        for tpl in ("thermal_50x25", "a4_24", "a4_40"):
            pdf_res = self.client.post(
                "/api/v1/variants/barcode-labels/",
                {**payload, "template": tpl, "output_format": "pdf"},
                format="json",
                **self._headers(),
            )
            self.assertEqual(pdf_res.status_code, status.HTTP_200_OK)
            self.assertEqual(pdf_res["Content-Type"], "application/pdf")
            self.assertTrue(pdf_res.content.startswith(b"%PDF-"))

    def test_cross_tenant_variant_barcode_rejected(self):
        other_tenant, other_owner, _ = make_tenant_with_owner_and_business()
        self.client.force_authenticate(user=other_owner)
        res = self.client.post(
            "/api/v1/variants/barcode-labels/",
            {
                "items": [{"variant_id": str(self.v1.public_id), "quantity": 1}],
                "output_format": "json",
            },
            format="json",
            **self._headers(other_tenant),
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

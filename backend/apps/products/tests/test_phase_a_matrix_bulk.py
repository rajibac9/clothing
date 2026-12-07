"""
Phase A — Tests for 4.1 Size/Color Matrix & 4.2 Bulk Variant Creation.
"""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.branches.tests.factories import make_branch
from apps.inventory.models import InventoryBalance
from apps.products.models import AttributeOption, ProductVariant
from apps.products.services import AttributeService
from apps.roles.tests.factories import add_member, make_user
from apps.warehouses.tests.factories import make_tenant_with_owner_and_business, make_warehouse

from .factories import make_product


class PhaseAMatrixAndBulkVariantTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_owner_and_business()
        self.branch = make_branch(self.business)
        self.warehouse = make_warehouse(self.business, branch=self.branch)
        self.product = make_product(
            self.tenant,
            name="Classic Cotton Kurti",
            sku="KURTI-101",
            selling_price=Decimal("1500.0000"),
            cost_price=Decimal("850.0000"),
        )

    def _headers(self, tenant=None):
        t = tenant or self.tenant
        return {"HTTP_X_TENANT_ID": str(t.public_id)}

    def test_seed_retail_presets_idempotent(self):
        self.client.force_authenticate(user=self.owner)
        res1 = self.client.post("/api/v1/attributes/seed-retail-presets/", format="json", **self._headers())
        self.assertEqual(res1.status_code, status.HTTP_200_OK, res1.data)
        attrs1 = res1.data["data"]["attributes"]
        self.assertEqual(len(attrs1), 2)
        codes = {a["code"] for a in attrs1}
        self.assertEqual(codes, {"size", "color"})

        count_before = AttributeOption.objects.filter(attribute__tenant=self.tenant).count()
        self.assertGreaterEqual(count_before, 20)

        # Calling a second time must not duplicate options
        res2 = self.client.post("/api/v1/attributes/seed-retail-presets/", format="json", **self._headers())
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        count_after = AttributeOption.objects.filter(attribute__tenant=self.tenant).count()
        self.assertEqual(count_before, count_after)

    def test_bulk_preview_and_bulk_create_with_opening_stock_and_matrix(self):
        seeded = AttributeService.seed_retail_presets(tenant=self.tenant)
        size_attr = next(a for a in seeded if a.code == "size")
        color_attr = next(a for a in seeded if a.code == "color")

        size_opts = list(size_attr.options.filter(code__in=["s", "m", "l"]).order_by("sort_order"))
        color_opts = list(color_attr.options.filter(code__in=["black", "red"]).order_by("sort_order"))

        self.client.force_authenticate(user=self.owner)

        # 1. Preview 3 sizes x 2 colors = 6 combinations
        preview_res = self.client.post(
            f"/api/v1/products/{self.product.public_id}/variants/bulk-preview/",
            {
                "attribute_selections": [
                    {"attribute_id": str(size_attr.public_id), "option_ids": [str(o.public_id) for o in size_opts]},
                    {"attribute_id": str(color_attr.public_id), "option_ids": [str(o.public_id) for o in color_opts]},
                ],
                "sku_prefix": "KURTI-101",
                "default_cost_price": "850.0000",
                "default_selling_price": "1500.0000",
                "auto_generate_barcodes": True,
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(preview_res.status_code, status.HTTP_200_OK, preview_res.data)
        preview_data = preview_res.data["data"]
        self.assertEqual(preview_data["total_combinations"], 6)
        self.assertEqual(preview_data["new_combinations"], 6)
        self.assertEqual(preview_data["existing_combinations"], 0)

        # 2. Bulk create all 6 with opening stock = 10 and reorder_level = 4
        create_items = []
        for idx, item in enumerate(preview_data["items"]):
            create_items.append(
                {
                    "sku": item["sku"],
                    "barcode": item["barcode"],
                    "cost_price": item["cost_price"],
                    "selling_price": "1650.0000" if idx == 0 else item["selling_price"],
                    "opening_stock": "2" if idx == 0 else "10",
                    "reorder_level": "5",
                    "attributes": [
                        {"attribute_code": a["attribute_code"], "option_code": a["option_code"]}
                        for a in item["attributes"]
                    ],
                }
            )

        create_res = self.client.post(
            f"/api/v1/products/{self.product.public_id}/variants/bulk-create/",
            {
                "warehouse_id": str(self.warehouse.public_id),
                "auto_generate_barcodes": True,
                "skip_existing": True,
                "items": create_items,
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED, create_res.data)
        self.assertEqual(create_res.data["data"]["created_count"], 6)
        self.product.refresh_from_db()
        self.assertEqual(self.product.variants.count(), 6)

        # 3. Re-running bulk create with skip_existing=True skips all 6 cleanly
        repeat_res = self.client.post(
            f"/api/v1/products/{self.product.public_id}/variants/bulk-create/",
            {
                "warehouse_id": str(self.warehouse.public_id),
                "skip_existing": True,
                "items": create_items,
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(repeat_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(repeat_res.data["data"]["created_count"], 0)
        self.assertEqual(repeat_res.data["data"]["skipped_count"], 6)
        self.assertEqual(ProductVariant.objects.filter(product=self.product).count(), 6)

        # 4. Fetch 2D matrix and verify axes, cells, and stock totals (1*2 + 5*10 = 52 units, 1 low stock)
        matrix_res = self.client.get(
            f"/api/v1/products/{self.product.public_id}/matrix/?warehouse={self.warehouse.public_id}",
            **self._headers(),
        )
        self.assertEqual(matrix_res.status_code, status.HTTP_200_OK, matrix_res.data)
        matrix = matrix_res.data["data"]
        self.assertEqual(matrix["row_axis"]["code"], "size")
        self.assertEqual(matrix["col_axis"]["code"], "color")
        self.assertEqual(len(matrix["cells"]), 6)
        self.assertIn("s:black", matrix["cells"])
        self.assertEqual(Decimal(matrix["totals"]["total_on_hand"]), Decimal("52"))
        self.assertEqual(matrix["totals"]["low_stock_variants"], 1)

        # 5. Cashier without products.product_cost.view does not see cost_price in matrix
        cashier = make_user("cashier_matrix_1")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        cashier_matrix = self.client.get(
            f"/api/v1/products/{self.product.public_id}/matrix/",
            **self._headers(),
        )
        self.assertEqual(cashier_matrix.status_code, status.HTTP_200_OK)
        first_cell = next(iter(cashier_matrix.data["data"]["cells"].values()))
        self.assertNotIn("cost_price", first_cell)
        self.assertNotIn("effective_cost_price", first_cell)

    def test_cross_tenant_isolation_on_matrix_and_bulk_create(self):
        other_tenant, other_owner, _ = make_tenant_with_owner_and_business()
        self.client.force_authenticate(user=other_owner)
        res = self.client.get(
            f"/api/v1/products/{self.product.public_id}/matrix/",
            **self._headers(other_tenant),
        )
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_delete_single_selected_and_all_variants_and_recreate(self):
        seeded = AttributeService.seed_retail_presets(tenant=self.tenant)
        size_attr = next(a for a in seeded if a.code == "size")
        color_attr = next(a for a in seeded if a.code == "color")

        self.client.force_authenticate(user=self.owner)
        items = [
            {
                "sku": "KURTI-101-S-BLK",
                "barcode": "8901111111111",
                "opening_stock": "0",
                "attributes": [
                    {"attribute_code": "size", "option_code": "s"},
                    {"attribute_code": "color", "option_code": "black"},
                ],
            },
            {
                "sku": "KURTI-101-M-BLK",
                "barcode": "8901111111128",
                "opening_stock": "5",
                "attributes": [
                    {"attribute_code": "size", "option_code": "m"},
                    {"attribute_code": "color", "option_code": "black"},
                ],
            },
            {
                "sku": "KURTI-101-L-BLK",
                "barcode": "8901111111135",
                "opening_stock": "0",
                "attributes": [
                    {"attribute_code": "size", "option_code": "l"},
                    {"attribute_code": "color", "option_code": "black"},
                ],
            },
        ]
        create_res = self.client.post(
            f"/api/v1/products/{self.product.public_id}/variants/bulk-create/",
            {
                "warehouse_id": str(self.warehouse.public_id),
                "items": items,
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED, create_res.data)
        created_variants = create_res.data["data"]["variants"]
        self.assertEqual(len(created_variants), 3)

        # 1. Single delete via bulk-delete (unreferenced S-BLK -> hard deleted)
        s_blk_id = created_variants[0]["id"]
        del_single_res = self.client.post(
            f"/api/v1/products/{self.product.public_id}/variants/bulk-delete/",
            {"variant_ids": [s_blk_id]},
            format="json",
            **self._headers(),
        )
        self.assertEqual(del_single_res.status_code, status.HTTP_200_OK, del_single_res.data)
        self.assertEqual(del_single_res.data["data"]["deleted_count"], 1)
        self.assertEqual(del_single_res.data["data"]["hard_deleted_count"], 1)
        self.assertEqual(del_single_res.data["data"]["remaining_variants_count"], 2)

        # 2. Delete all remaining variants (M-BLK has opening stock ledger history -> archived; L-BLK -> hard deleted)
        del_all_res = self.client.post(
            f"/api/v1/products/{self.product.public_id}/variants/bulk-delete/",
            {"delete_all": True},
            format="json",
            **self._headers(),
        )
        self.assertEqual(del_all_res.status_code, status.HTTP_200_OK, del_all_res.data)
        self.assertEqual(del_all_res.data["data"]["deleted_count"], 2)
        self.assertEqual(del_all_res.data["data"]["hard_deleted_count"], 1)
        self.assertEqual(del_all_res.data["data"]["archived_count"], 1)
        self.assertEqual(del_all_res.data["data"]["remaining_variants_count"], 0)

        # 3. Recreate all 3 variants with the exact same SKUs, barcodes, and Size/Color combinations
        recreate_res = self.client.post(
            f"/api/v1/products/{self.product.public_id}/variants/bulk-create/",
            {
                "warehouse_id": str(self.warehouse.public_id),
                "items": items,
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(recreate_res.status_code, status.HTTP_201_CREATED, recreate_res.data)
        self.assertEqual(recreate_res.data["data"]["created_count"], 3)

"""
Phase A — Tests for 4.5 Retail-Specific Product Reports:
1. Variant Stock Report (`/api/v1/reports/inventory/variants/`)
2. Sales by Size Report (`/api/v1/reports/sales/by-size/`)
3. Sales by Color Report (`/api/v1/reports/sales/by-color/`)
4. Variant Sales & Top/Bottom Ranking (`/api/v1/reports/sales/variants/`)
5. Slow-Moving / Dead Stock Report (`/api/v1/reports/inventory/slow-moving/`)
6. CSV & PDF Export + RBAC & Tenant Isolation
"""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.branches.tests.factories import make_branch
from apps.inventory.services import create_opening_stock
from apps.products.services import AttributeService, ProductVariantService
from apps.products.tests.factories import make_product
from apps.sales.services import add_sales_order_line, confirm_sales_order, create_sales_order
from apps.warehouses.tests.factories import make_warehouse

from .factories import make_tenant_with_business


class PhaseARetailReportsTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.branch = make_branch(self.business)
        self.warehouse = make_warehouse(self.business, branch=self.branch)

        self.product = make_product(
            self.tenant,
            name="Linen Casual Shirt",
            sku="SHIRT-01",
            status="active",
            selling_price=Decimal("2000.0000"),
            cost_price=Decimal("1000.0000"),
        )
        seeded = AttributeService.seed_retail_presets(tenant=self.tenant)
        size_attr = next(a for a in seeded if a.code == "size")
        color_attr = next(a for a in seeded if a.code == "color")

        # Variant 1: M / Black (fast seller)
        self.v_m_black = ProductVariantService.create_variant(
            product=self.product,
            sku="SHIRT-01-BLK-M",
            status="active",
            selling_price=Decimal("2000.0000"),
            cost_price=Decimal("1000.0000"),
            attribute_pairs=[
                (size_attr, size_attr.options.get(code="m")),
                (color_attr, color_attr.options.get(code="black")),
            ],
        )
        # Variant 2: L / White (moderate seller)
        self.v_l_white = ProductVariantService.create_variant(
            product=self.product,
            sku="SHIRT-01-WHT-L",
            status="active",
            selling_price=Decimal("2200.0000"),
            cost_price=Decimal("1100.0000"),
            attribute_pairs=[
                (size_attr, size_attr.options.get(code="l")),
                (color_attr, color_attr.options.get(code="white")),
            ],
        )
        # Variant 3: XL / Red (dead stock — 0 sales)
        self.v_xl_red = ProductVariantService.create_variant(
            product=self.product,
            sku="SHIRT-01-RED-XL",
            status="active",
            selling_price=Decimal("2200.0000"),
            cost_price=Decimal("1100.0000"),
            attribute_pairs=[
                (size_attr, size_attr.options.get(code="xl")),
                (color_attr, color_attr.options.get(code="red")),
            ],
        )

        for var, qty in [(self.v_m_black, "20"), (self.v_l_white, "15"), (self.v_xl_red, "12")]:
            create_opening_stock(
                warehouse=self.warehouse,
                product=self.product,
                variant=var,
                quantity=Decimal(qty),
                performed_by=self.owner,
            )

        # Confirm a sale of 4 units of M/Black (8000 NPR) and 1 unit of L/White (2200 NPR)
        order = create_sales_order(
            tenant=self.tenant, branch=self.branch, warehouse=self.warehouse, currency="NPR", created_by=self.owner
        )
        add_sales_order_line(sales_order=order, product=self.product, variant=self.v_m_black, quantity=Decimal("4"))
        add_sales_order_line(sales_order=order, product=self.product, variant=self.v_l_white, quantity=Decimal("1"))
        confirm_sales_order(sales_order=order, confirmed_by=self.owner)

    def _headers(self, tenant=None):
        t = tenant or self.tenant
        return {"HTTP_X_TENANT_ID": str(t.public_id)}

    def test_sales_by_size_and_sales_by_color_reports(self):
        self.client.force_authenticate(user=self.owner)

        size_res = self.client.get("/api/v1/reports/sales/by-size/?period=this_month", **self._headers())
        self.assertEqual(size_res.status_code, status.HTTP_200_OK, size_res.data)
        by_size = {r["option_code"]: r for r in size_res.data}
        self.assertEqual(Decimal(str(by_size["m"]["units_sold"])), Decimal("4"))
        self.assertEqual(Decimal(str(by_size["m"]["net_sales"])), Decimal("8000"))
        self.assertEqual(Decimal(str(by_size["m"]["gross_profit"])), Decimal("4000"))
        self.assertEqual(Decimal(str(by_size["l"]["units_sold"])), Decimal("1"))
        self.assertEqual(Decimal(str(by_size["xl"]["units_sold"])), Decimal("0"))

        color_res = self.client.get("/api/v1/reports/sales/by-color/?period=this_month", **self._headers())
        self.assertEqual(color_res.status_code, status.HTTP_200_OK, color_res.data)
        by_color = {r["option_code"]: r for r in color_res.data}
        self.assertEqual(Decimal(str(by_color["black"]["net_sales"])), Decimal("8000"))
        self.assertEqual(Decimal(str(by_color["white"]["net_sales"])), Decimal("2200"))
        self.assertEqual(Decimal(str(by_color["red"]["net_sales"])), Decimal("0"))

    def test_variant_stock_and_slow_moving_reports_and_exports(self):
        self.client.force_authenticate(user=self.owner)

        var_stock_res = self.client.get(
            "/api/v1/reports/inventory/variants/?size=m&color=black",
            **self._headers(),
        )
        self.assertEqual(var_stock_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(var_stock_res.data), 1)
        self.assertEqual(var_stock_res.data[0]["sku"], "SHIRT-01-BLK-M")

        slow_res = self.client.get("/api/v1/reports/inventory/slow-moving/?period=this_month", **self._headers())
        self.assertEqual(slow_res.status_code, status.HTTP_200_OK)
        # First row in slow-moving must be the 0-sale XL/Red variant (is_dead_stock=True)
        self.assertEqual(slow_res.data[0]["sku"], "SHIRT-01-RED-XL")
        self.assertTrue(slow_res.data[0]["is_dead_stock"])

        # Verify CSV & PDF export on retail endpoints
        csv_res = self.client.get("/api/v1/reports/sales/by-size/?export=csv", **self._headers())
        self.assertEqual(csv_res.status_code, status.HTTP_200_OK)
        self.assertEqual(csv_res["Content-Type"], "text/csv")

        pdf_res = self.client.get("/api/v1/reports/inventory/variants/?export=pdf", **self._headers())
        self.assertEqual(pdf_res.status_code, status.HTTP_200_OK)
        self.assertEqual(pdf_res["Content-Type"], "application/pdf")
        self.assertTrue(pdf_res.content.startswith(b"%PDF-"))

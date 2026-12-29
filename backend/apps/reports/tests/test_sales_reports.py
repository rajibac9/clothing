from decimal import Decimal

from django.test import TestCase

from apps.reports.dates import resolve_period
from apps.reports.selectors.products import brand_report, category_report, product_sales_report, top_products, worst_performing_products
from apps.reports.selectors.sales import sales_by_branch, sales_by_channel, sales_summary, sales_trend

from .factories import make_confirmed_sale, make_stocked_product, make_tenant_with_business


class SalesSummaryTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.product = make_stocked_product(self.tenant, self.warehouse, selling_price=Decimal("100"), cost_price=Decimal("40"))
        self.period = resolve_period(tenant=self.tenant, preset="this_month")

    def test_summary_matches_source_transaction(self):
        make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=Decimal("2"), actor=self.owner)
        result = sales_summary(tenant=self.tenant, period=self.period)
        self.assertEqual(result["gross_sales"], Decimal("200.0000"))
        self.assertEqual(result["net_sales"], Decimal("200.0000"))
        self.assertEqual(result["total_orders"], 1)
        self.assertEqual(result["items_sold"], Decimal("2.0000"))
        self.assertEqual(result["average_order_value"], Decimal("200.00"))
        self.assertEqual(result["cost_of_goods_sold"], Decimal("80.00000000"))
        self.assertEqual(result["gross_profit"], Decimal("120.00000000"))
        self.assertEqual(result["margin_percent"], Decimal("60.00"))

    def test_discount_reduces_net_sales_not_gross(self):
        make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), actor=self.owner, discount_amount=Decimal("10"))
        result = sales_summary(tenant=self.tenant, period=self.period)
        self.assertEqual(result["gross_sales"], Decimal("100.0000"))
        self.assertEqual(result["discounts"], Decimal("10.0000"))
        self.assertEqual(result["net_sales"], Decimal("90.0000"))

    def test_draft_and_cancelled_orders_excluded(self):
        from apps.sales.services import create_sales_order

        create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR")  # stays DRAFT
        result = sales_summary(tenant=self.tenant, period=self.period)
        self.assertEqual(result["total_orders"], 0)
        self.assertEqual(result["gross_sales"], Decimal("0"))

    def test_empty_data_returns_zero_not_error(self):
        result = sales_summary(tenant=self.tenant, period=self.period)
        self.assertEqual(result["total_orders"], 0)
        self.assertEqual(result["gross_sales"], Decimal("0"))
        self.assertIsNone(result["average_order_value"])  # zero orders -> no AOV, never a ZeroDivisionError
        self.assertIsNone(result["margin_percent"])

    def test_tenant_isolation(self):
        from apps.warehouses.tests.factories import make_tenant_with_owner_and_business, make_warehouse as make_wh2

        other_tenant, other_owner, other_business = make_tenant_with_owner_and_business()
        other_warehouse = make_wh2(other_business)
        other_product = make_stocked_product(other_tenant, other_warehouse, selling_price=Decimal("500"))
        make_confirmed_sale(other_tenant, other_warehouse, other_product, quantity=Decimal("1"), actor=other_owner)

        make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), actor=self.owner)
        result = sales_summary(tenant=self.tenant, period=self.period)
        self.assertEqual(result["gross_sales"], Decimal("100.0000"))  # never includes the other tenant's $500 sale


class SalesTrendTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.product = make_stocked_product(self.tenant, self.warehouse, selling_price=Decimal("50"), cost_price=Decimal("20"))

    def test_trend_groups_by_month(self):
        make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), actor=self.owner)
        period = resolve_period(tenant=self.tenant, preset="this_year")
        rows = sales_trend(tenant=self.tenant, period=period, grouping="month")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["sales"], Decimal("50.0000"))
        self.assertEqual(rows[0]["profit"], Decimal("30.0000"))


class SalesByBranchChannelTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        from apps.branches.tests.factories import make_branch
        from apps.warehouses.tests.factories import make_warehouse

        self.branch = make_branch(self.business)
        self.warehouse = make_warehouse(self.business, branch=self.branch)
        self.product = make_stocked_product(self.tenant, self.warehouse, selling_price=Decimal("100"))
        self.period = resolve_period(tenant=self.tenant, preset="this_month")

    def test_sales_by_branch(self):
        make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), actor=self.owner, branch=self.branch)
        rows = sales_by_branch(tenant=self.tenant, period=self.period)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["branch_id"], self.branch.public_id)
        self.assertEqual(rows[0]["sales"], Decimal("100.0000"))

    def test_sales_by_channel_pos_vs_sales(self):
        from apps.pos.services import add_cart_item, checkout_pos_cart, create_cart, create_register, open_session

        make_confirmed_sale(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), actor=self.owner)  # plain Sales

        register = create_register(business=self.business, branch=self.branch, warehouse=self.warehouse, name="R1", code="R1")
        session = open_session(tenant=self.tenant, register=register, cashier=self.owner, opening_cash=Decimal("0"))
        cart = create_cart(tenant=self.tenant, session=session, created_by=self.owner)
        add_cart_item(cart=cart, product=self.product, quantity=Decimal("1"))
        checkout_pos_cart(cart=cart, actor=self.owner)

        result = sales_by_channel(tenant=self.tenant, period=self.period)
        by_key = {row["key"]: (row["orders"], row["sales"]) for row in result["channels"]}
        one = (1, Decimal("100.0000"))
        self.assertEqual(by_key, {"website": (0, 0), "chat": (0, 0), "pos": one, "other": one})
        self.assertEqual({row["label"] for row in result["sources"]}, {"Till", "Not said"})


class ProductCategoryBrandReportTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.period = resolve_period(tenant=self.tenant, preset="this_month")

    def test_product_sales_report(self):
        from .factories import make_category

        category = make_category(self.tenant)
        product = make_stocked_product(self.tenant, self.warehouse, selling_price=Decimal("100"), cost_price=Decimal("30"), category=category)
        make_confirmed_sale(self.tenant, self.warehouse, product, quantity=Decimal("2"), actor=self.owner)

        rows = product_sales_report(tenant=self.tenant, period=self.period)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["net_sales"], Decimal("200.0000"))
        self.assertEqual(rows[0]["gross_profit"], Decimal("140.0000"))

        cat_rows = category_report(tenant=self.tenant, period=self.period)
        self.assertEqual(cat_rows[0]["category_id"], category.public_id)

    def test_top_and_worst_products_sorting(self):
        product_a = make_stocked_product(self.tenant, self.warehouse, name="A", sku="SKU-A", selling_price=Decimal("100"))
        product_b = make_stocked_product(self.tenant, self.warehouse, name="B", sku="SKU-B", selling_price=Decimal("10"))
        make_confirmed_sale(self.tenant, self.warehouse, product_a, quantity=Decimal("1"), actor=self.owner)
        make_confirmed_sale(self.tenant, self.warehouse, product_b, quantity=Decimal("1"), actor=self.owner)

        top = top_products(tenant=self.tenant, period=self.period, sort_by="revenue", limit=5)
        self.assertEqual(top[0]["product_name"], "A")

        worst = worst_performing_products(tenant=self.tenant, period=self.period, sort_by="revenue", limit=5)
        self.assertEqual(worst[0]["product_name"], "B")

    def test_brand_report(self):
        from .factories import make_brand

        brand = make_brand(self.tenant)
        product = make_stocked_product(self.tenant, self.warehouse, selling_price=Decimal("50"), brand=brand)
        make_confirmed_sale(self.tenant, self.warehouse, product, quantity=Decimal("1"), actor=self.owner)
        rows = brand_report(tenant=self.tenant, period=self.period)
        self.assertEqual(rows[0]["brand_id"], brand.public_id)
        self.assertEqual(rows[0]["products_sold"], 1)

    def test_empty_catalog_returns_empty_list(self):
        self.assertEqual(product_sales_report(tenant=self.tenant, period=self.period), [])
        self.assertEqual(category_report(tenant=self.tenant, period=self.period), [])

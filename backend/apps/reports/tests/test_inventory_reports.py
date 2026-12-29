from decimal import Decimal

from django.test import TestCase

from apps.reports.dates import resolve_period
from apps.reports.selectors.inventory import inventory_dashboard, inventory_turnover, low_stock_report, out_of_stock_report, stock_movement_report

from .factories import make_confirmed_sale, make_stocked_product, make_tenant_with_business


class InventoryDashboardTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)

    def test_inventory_value_uses_cost_price(self):
        make_stocked_product(self.tenant, self.warehouse, quantity=Decimal("10"), cost_price=Decimal("25"))
        result = inventory_dashboard(tenant=self.tenant)
        self.assertEqual(result["inventory_value"], Decimal("250.00000000"))
        self.assertEqual(result["total_units"], Decimal("10.0000"))

    def test_low_stock_only_with_configured_reorder_level(self):
        from apps.inventory.models import InventoryBalance

        product = make_stocked_product(self.tenant, self.warehouse, quantity=Decimal("5"))
        self.assertEqual(low_stock_report(tenant=self.tenant), [])  # no reorder_level configured -> never guessed

        balance = InventoryBalance.objects.get(item__product=product, warehouse=self.warehouse)
        balance.reorder_level = Decimal("10")
        balance.save(update_fields=["reorder_level"])
        rows = low_stock_report(tenant=self.tenant)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["current_stock"], Decimal("5.0000"))

    def test_out_of_stock_report(self):
        from apps.inventory.models import InventoryBalance

        product = make_stocked_product(self.tenant, self.warehouse, quantity=Decimal("1"))
        balance = InventoryBalance.objects.get(item__product=product, warehouse=self.warehouse)
        balance.on_hand_quantity = Decimal("0")
        balance.save(update_fields=["on_hand_quantity"])
        rows = out_of_stock_report(tenant=self.tenant)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["product_id"], product.public_id)

    def test_empty_warehouse_no_error(self):
        result = inventory_dashboard(tenant=self.tenant)
        self.assertEqual(result["total_products"], 0)
        self.assertEqual(result["inventory_value"], Decimal("0"))


class InventoryTurnoverTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        from apps.warehouses.tests.factories import make_warehouse

        self.warehouse = make_warehouse(self.business)
        self.period = resolve_period(tenant=self.tenant, preset="this_month")

    def test_turnover_zero_inventory_never_divides_by_zero(self):
        result = inventory_turnover(tenant=self.tenant, period=self.period)
        self.assertIsNone(result["turnover_ratio"])

    def test_turnover_computed_from_cogs_and_current_value(self):
        product = make_stocked_product(self.tenant, self.warehouse, quantity=Decimal("100"), selling_price=Decimal("50"), cost_price=Decimal("10"))
        make_confirmed_sale(self.tenant, self.warehouse, product, quantity=Decimal("5"), actor=self.owner)
        result = inventory_turnover(tenant=self.tenant, period=self.period)
        self.assertEqual(result["cost_of_goods_sold"], Decimal("50.00000000"))
        self.assertIsNotNone(result["turnover_ratio"])


class StockMovementReportTests(TestCase):
    def test_movements_reflect_opening_stock(self):
        tenant, owner, business = make_tenant_with_business()
        from apps.warehouses.tests.factories import make_warehouse

        warehouse = make_warehouse(business)
        make_stocked_product(tenant, warehouse, quantity=Decimal("30"))
        period = resolve_period(tenant=tenant, preset="this_month")
        rows = stock_movement_report(tenant=tenant, period=period)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["movement_type"], "opening")
        self.assertEqual(rows[0]["quantity_in"], Decimal("30.0000"))
        self.assertEqual(rows[0]["warehouse_name"], warehouse.name)
        self.assertTrue(rows[0]["product_name"])

    def test_a_promised_piece_has_not_moved(self):
        from apps.inventory.models import StockMovement, StockMovementType
        from apps.warehouses.tests.factories import make_warehouse

        tenant, owner, business = make_tenant_with_business()
        warehouse = make_warehouse(business)
        product = make_stocked_product(tenant, warehouse, quantity=Decimal("30"))
        opening = StockMovement.objects.get(tenant=tenant, item__product=product)
        StockMovement.objects.create(
            tenant=tenant, item=opening.item, warehouse=warehouse, movement_type=StockMovementType.RESERVATION, quantity=Decimal("2"), occurred_at=opening.occurred_at
        )
        rows = stock_movement_report(tenant=tenant, period=resolve_period(tenant=tenant, preset="this_month"))
        self.assertEqual([row["movement_type"] for row in rows], ["opening"])

"""Phase 12 spec sections 11-18, 23 — SO lines, snapshots, pricing, override, totals."""

from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.sales.services import add_sales_order_line, remove_sales_order_line, update_sales_order_line

from .factories import make_product, make_sales_order, make_tenant_with_warehouse, make_unit, make_variant, make_variant_attribute


class SalesOrderLineTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="SOL-1", selling_price=Decimal("15"))
        self.so = make_sales_order(self.tenant, self.warehouse)

    def test_add_simple_product_line_uses_effective_price(self):
        line = add_sales_order_line(sales_order=self.so, product=self.product, quantity=Decimal("2"))
        self.assertEqual(line.list_price, Decimal("15.0000"))
        self.assertEqual(line.unit_price, Decimal("15.0000"))
        self.assertEqual(line.line_total, Decimal("30.0000"))
        self.assertFalse(line.is_price_overridden)
        self.so.refresh_from_db()
        self.assertEqual(self.so.subtotal, Decimal("30.0000"))

    def test_snapshot_fields_captured(self):
        line = add_sales_order_line(sales_order=self.so, product=self.product, quantity=Decimal("1"))
        self.assertEqual(line.sku_snapshot, "SOL-1")
        self.assertEqual(line.product_name_snapshot, self.product.name)

    def test_product_rename_does_not_change_existing_line_snapshot(self):
        line = add_sales_order_line(sales_order=self.so, product=self.product, quantity=Decimal("1"))
        self.product.name = "Renamed Product"
        self.product.save(update_fields=["name"])
        line.refresh_from_db()
        self.assertNotEqual(line.product_name_snapshot, "Renamed Product")

    def test_variant_line_uses_variant_effective_price(self):
        variant_product = make_product(self.tenant, sku="SOL-VBASE", selling_price=Decimal("10"))
        color, options = make_variant_attribute(self.tenant, "Color", ["Black"])
        variant = make_variant(variant_product, sku="SOL-VAR-1", attribute_pairs=[(color, options["Black"])], selling_price=Decimal("12"))
        line = add_sales_order_line(sales_order=self.so, product=variant_product, variant=variant, quantity=Decimal("1"))
        self.assertEqual(line.list_price, Decimal("12.0000"))

    def test_variant_without_own_price_falls_back_to_product(self):
        variant_product = make_product(self.tenant, sku="SOL-VBASE-2", selling_price=Decimal("8"))
        color, options = make_variant_attribute(self.tenant, "Size", ["M"])
        variant = make_variant(variant_product, sku="SOL-VAR-2", attribute_pairs=[(color, options["M"])])
        line = add_sales_order_line(sales_order=self.so, product=variant_product, variant=variant, quantity=Decimal("1"))
        self.assertEqual(line.list_price, Decimal("8.0000"))

    def test_variant_must_belong_to_product(self):
        other_product = make_product(self.tenant, sku="SOL-OTHER")
        variant_product = make_product(self.tenant, sku="SOL-VBASE-3")
        color, options = make_variant_attribute(self.tenant, "Size2", ["L"])
        variant = make_variant(variant_product, sku="SOL-VAR-3", attribute_pairs=[(color, options["L"])])
        with self.assertRaises(ApplicationError):
            add_sales_order_line(sales_order=self.so, product=other_product, variant=variant, quantity=Decimal("1"))

    def test_cross_tenant_product_rejected(self):
        other_tenant, _, _, _ = make_tenant_with_warehouse()
        foreign_product = make_product(other_tenant, sku="FOREIGN-SOL-1")
        with self.assertRaises(ApplicationError):
            add_sales_order_line(sales_order=self.so, product=foreign_product, quantity=Decimal("1"))

    def test_price_override_requires_reason(self):
        with self.assertRaises(ApplicationError):
            add_sales_order_line(sales_order=self.so, product=self.product, quantity=Decimal("1"), unit_price=Decimal("10"))

    def test_price_override_recorded(self):
        line = add_sales_order_line(
            sales_order=self.so, product=self.product, quantity=Decimal("1"), unit_price=Decimal("10"),
            price_override_reason="Manager discount", price_overridden_by=self.owner,
        )
        self.assertTrue(line.is_price_overridden)
        self.assertEqual(line.price_override_reason, "Manager discount")
        self.assertEqual(line.price_overridden_by_id, self.owner.id)
        self.assertEqual(line.list_price, Decimal("15.0000"))
        self.assertEqual(line.unit_price, Decimal("10.0000"))

    def test_quantity_precision_rejected_for_whole_unit(self):
        pcs = make_unit(self.tenant, code="PCS-SO", name="Pieces", decimal_precision=0)
        product = make_product(self.tenant, sku="SOL-PRECISION-1", unit=pcs, selling_price=Decimal("1"))
        with self.assertRaises(ApplicationError):
            add_sales_order_line(sales_order=self.so, product=product, quantity=Decimal("1.25"))

    def test_line_discount_cannot_exceed_subtotal(self):
        with self.assertRaises(ApplicationError):
            add_sales_order_line(sales_order=self.so, product=self.product, quantity=Decimal("1"), discount_amount=Decimal("100"))

    def test_update_line_recalculates_totals(self):
        line = add_sales_order_line(sales_order=self.so, product=self.product, quantity=Decimal("2"))
        update_sales_order_line(line=line, quantity=Decimal("4"))
        line.refresh_from_db()
        self.assertEqual(line.line_total, Decimal("60.0000"))
        self.so.refresh_from_db()
        self.assertEqual(self.so.subtotal, Decimal("60.0000"))

    def test_remove_line_recalculates_totals(self):
        line1 = add_sales_order_line(sales_order=self.so, product=self.product, quantity=Decimal("1"))
        other_product = make_product(self.tenant, sku="SOL-2", selling_price=Decimal("5"))
        add_sales_order_line(sales_order=self.so, product=other_product, quantity=Decimal("1"))
        remove_sales_order_line(line=line1)
        self.so.refresh_from_db()
        self.assertEqual(self.so.subtotal, Decimal("5.0000"))

    def test_header_charges_included_in_total(self):
        from apps.sales.services import update_sales_order

        add_sales_order_line(sales_order=self.so, product=self.product, quantity=Decimal("1"), )
        update_sales_order(
            sales_order=self.so, discount_amount=Decimal("2"), tax_amount=Decimal("1"), shipping_amount=Decimal("3"), other_charges=Decimal("1")
        )
        self.so.refresh_from_db()
        # subtotal (15) - discount (2) + tax (1) + shipping (3) + other (1) = 18
        self.assertEqual(self.so.total_amount, Decimal("18.0000"))

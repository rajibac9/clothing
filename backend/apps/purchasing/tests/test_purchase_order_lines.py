"""Phase 10 spec sections 8-13, 16, 40-41 — PO lines, snapshots, MOQ, order multiple, totals."""

from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.purchasing.services import add_purchase_order_line, remove_purchase_order_line, update_purchase_order_line

from .factories import (
    make_product,
    make_purchase_order,
    make_supplier_product,
    make_tenant_with_supplier_and_warehouse,
    make_unit,
    make_variant,
    make_variant_attribute,
)


class PurchaseOrderLineTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse, self.supplier = make_tenant_with_supplier_and_warehouse()
        self.product = make_product(self.tenant, sku="POL-1")
        self.po = make_purchase_order(self.tenant, self.supplier, self.warehouse)

    def test_add_simple_product_line(self):
        line = add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("10"), unit_cost=Decimal("5"))
        self.assertEqual(line.line_subtotal, Decimal("50.0000"))
        self.assertEqual(line.line_total, Decimal("50.0000"))
        self.po.refresh_from_db()
        self.assertEqual(self.po.subtotal, Decimal("50.0000"))
        self.assertEqual(self.po.total_amount, Decimal("50.0000"))

    def test_add_variant_line(self):
        variant_product = make_product(self.tenant, sku="POL-VAR-BASE")
        color, options = make_variant_attribute(self.tenant, "Color", ["Black"])
        variant = make_variant(variant_product, sku="POL-VAR-1", attribute_pairs=[(color, options["Black"])])
        line = add_purchase_order_line(
            purchase_order=self.po, product=variant_product, variant=variant, quantity=Decimal("5"), unit_cost=Decimal("2")
        )
        self.assertEqual(line.variant_id, variant.id)

    def test_a_line_says_which_size_and_color(self):
        from apps.purchasing.serializers import PurchaseOrderLineSerializer

        product = make_product(self.tenant, sku="POL-TEE")
        size, sizes = make_variant_attribute(self.tenant, "Size", ["M"])
        color, colors = make_variant_attribute(self.tenant, "Color", ["Black"])
        variant = make_variant(product, sku="POL-TEE-M", attribute_pairs=[(size, sizes["M"]), (color, colors["Black"])])
        line = add_purchase_order_line(purchase_order=self.po, product=product, variant=variant, quantity=Decimal("5"), unit_cost=Decimal("2"))
        plain = add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("1"), unit_cost=Decimal("1"))

        self.assertEqual(PurchaseOrderLineSerializer(line).data["options"], "Black / M")
        self.assertIsNone(PurchaseOrderLineSerializer(line).data["image_url"])
        self.assertEqual(PurchaseOrderLineSerializer(plain).data["options"], "")

    def test_variant_must_belong_to_product(self):
        other_product = make_product(self.tenant, sku="POL-OTHER")
        variant_product = make_product(self.tenant, sku="POL-VBASE-2")
        color, options = make_variant_attribute(self.tenant, "Size", ["M"])
        variant = make_variant(variant_product, sku="POL-VAR-2", attribute_pairs=[(color, options["M"])])
        with self.assertRaises(ApplicationError):
            add_purchase_order_line(purchase_order=self.po, product=other_product, variant=variant, quantity=Decimal("1"), unit_cost=Decimal("1"))

    def test_cross_tenant_product_rejected(self):
        other_tenant, _, _, _, _ = make_tenant_with_supplier_and_warehouse()
        foreign_product = make_product(other_tenant, sku="FOREIGN-1")
        with self.assertRaises(ApplicationError):
            add_purchase_order_line(purchase_order=self.po, product=foreign_product, quantity=Decimal("1"), unit_cost=Decimal("1"))

    def test_supplier_product_snapshot(self):
        sp = make_supplier_product(self.tenant, self.supplier, product=self.product, unit_cost=Decimal("7.5"), supplier_sku="VENDOR-SKU-1")
        line = add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("3"), supplier_product=sp)
        self.assertEqual(line.unit_cost, Decimal("7.5000"))
        self.assertEqual(line.supplier_sku, "VENDOR-SKU-1")

        # Changing the SupplierProduct's cost afterward must NOT retroactively change the already-created line.
        sp.unit_cost = Decimal("99")
        sp.save(update_fields=["unit_cost"])
        line.refresh_from_db()
        self.assertEqual(line.unit_cost, Decimal("7.5000"))

    def test_supplier_product_must_match_this_pos_supplier(self):
        from apps.suppliers.tests.factories import make_supplier

        other_supplier = make_supplier(self.tenant, name="Other Vendor", code="OV1")
        sp = make_supplier_product(self.tenant, other_supplier, product=self.product, unit_cost=Decimal("5"))
        with self.assertRaises(ApplicationError):
            add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("1"), supplier_product=sp)

    def test_moq_enforced(self):
        sp = make_supplier_product(self.tenant, self.supplier, product=self.product, unit_cost=Decimal("5"), minimum_order_quantity=Decimal("10"))
        with self.assertRaises(ApplicationError):
            add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("5"), supplier_product=sp)
        # Exactly the MOQ is fine.
        line = add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("10"), supplier_product=sp)
        self.assertEqual(line.quantity, Decimal("10"))

    def test_order_multiple_enforced(self):
        sp = make_supplier_product(self.tenant, self.supplier, product=self.product, unit_cost=Decimal("5"), order_multiple=Decimal("12"))
        with self.assertRaises(ApplicationError):
            add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("13"), supplier_product=sp)
        line = add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("24"), supplier_product=sp)
        self.assertEqual(line.quantity, Decimal("24"))

    def test_no_moq_no_restriction(self):
        sp = make_supplier_product(self.tenant, self.supplier, product=self.product, unit_cost=Decimal("5"))
        line = add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("1"), supplier_product=sp)
        self.assertEqual(line.quantity, Decimal("1"))

    def test_unit_cost_required_without_supplier_product(self):
        with self.assertRaises(ApplicationError):
            add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("1"))

    def test_quantity_precision_rejected_for_whole_unit(self):
        pcs = make_unit(self.tenant, code="PCS-PO", name="Pieces", decimal_precision=0)
        product = make_product(self.tenant, sku="POL-PRECISION-1", unit=pcs)
        with self.assertRaises(ApplicationError):
            add_purchase_order_line(purchase_order=self.po, product=product, quantity=Decimal("1.25"), unit_cost=Decimal("1"))

    def test_line_discount_cannot_exceed_subtotal(self):
        with self.assertRaises(ApplicationError):
            add_purchase_order_line(
                purchase_order=self.po, product=self.product, quantity=Decimal("1"), unit_cost=Decimal("10"), discount_amount=Decimal("20")
            )

    def test_update_line_recalculates_totals(self):
        line = add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("2"), unit_cost=Decimal("10"))
        update_purchase_order_line(line=line, quantity=Decimal("4"))
        line.refresh_from_db()
        self.assertEqual(line.line_total, Decimal("40.0000"))
        self.po.refresh_from_db()
        self.assertEqual(self.po.subtotal, Decimal("40.0000"))

    def test_remove_line_recalculates_totals(self):
        line1 = add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("1"), unit_cost=Decimal("10"))
        other_product = make_product(self.tenant, sku="POL-2")
        add_purchase_order_line(purchase_order=self.po, product=other_product, quantity=Decimal("1"), unit_cost=Decimal("5"))
        remove_purchase_order_line(line=line1)
        self.po.refresh_from_db()
        self.assertEqual(self.po.subtotal, Decimal("5.0000"))

    def test_header_charges_included_in_total(self):
        from apps.purchasing.services import update_purchase_order

        add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("1"), unit_cost=Decimal("100"))
        update_purchase_order(
            purchase_order=self.po, discount_amount=Decimal("10"), tax_amount=Decimal("5"), shipping_amount=Decimal("15"), other_charges=Decimal("2")
        )
        self.po.refresh_from_db()
        # subtotal (100) - discount (10) + tax (5) + shipping (15) + other (2) = 112
        self.assertEqual(self.po.total_amount, Decimal("112.0000"))

"""Phase 10 spec sections 4-7, 32-35, 55 — PO creation, numbering, and lifecycle."""

from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.purchasing.services import (
    add_purchase_order_line,
    approve_purchase_order,
    cancel_purchase_order,
    close_purchase_order,
    create_purchase_order,
    send_purchase_order,
    submit_purchase_order,
    update_purchase_order,
)

from .factories import make_po_with_line, make_product, make_purchase_order, make_tenant_with_supplier_and_warehouse, make_warehouse


class PurchaseOrderCreationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse, self.supplier = make_tenant_with_supplier_and_warehouse()

    def test_create_po_generates_sequential_number(self):
        po1 = make_purchase_order(self.tenant, self.supplier, self.warehouse)
        po2 = make_purchase_order(self.tenant, self.supplier, self.warehouse)
        self.assertTrue(po1.po_number.startswith("PO-"))
        self.assertNotEqual(po1.po_number, po2.po_number)
        # Sequential — the numeric suffix increments by exactly one.
        suffix1 = int(po1.po_number.rsplit("-", 1)[1])
        suffix2 = int(po2.po_number.rsplit("-", 1)[1])
        self.assertEqual(suffix2, suffix1 + 1)

    def test_po_number_never_reused_across_tenants_independently(self):
        """Each tenant gets its own sequence starting at 1 (spec section
        5: tenant-scoped)."""
        other_tenant, _, other_business, other_warehouse, other_supplier = make_tenant_with_supplier_and_warehouse()
        po_a = make_purchase_order(self.tenant, self.supplier, self.warehouse)
        po_b = make_purchase_order(other_tenant, other_supplier, other_warehouse)
        self.assertEqual(po_a.po_number.rsplit("-", 1)[1], po_b.po_number.rsplit("-", 1)[1])

    def test_currency_defaults_to_supplier_effective_currency(self):
        po = make_purchase_order(self.tenant, self.supplier, self.warehouse)
        self.assertEqual(po.currency, self.supplier.effective_currency)

    def test_cross_tenant_supplier_rejected(self):
        other_tenant, _, _, other_warehouse, _ = make_tenant_with_supplier_and_warehouse()
        with self.assertRaises(ApplicationError):
            create_purchase_order(tenant=other_tenant, supplier=self.supplier, warehouse=other_warehouse, lines=[])

    def test_cross_tenant_warehouse_rejected(self):
        _, _, _, other_warehouse, _ = make_tenant_with_supplier_and_warehouse()
        with self.assertRaises(ApplicationError):
            create_purchase_order(tenant=self.tenant, supplier=self.supplier, warehouse=other_warehouse, lines=[])

    def test_po_starts_in_draft(self):
        po = make_purchase_order(self.tenant, self.supplier, self.warehouse)
        self.assertEqual(po.status, "draft")
        self.assertTrue(po.is_editable)


class PurchaseOrderLifecycleTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse, self.supplier = make_tenant_with_supplier_and_warehouse()
        self.product = make_product(self.tenant, sku="PO-LIFE-1")
        self.po, self.line = make_po_with_line(self.tenant, self.supplier, self.warehouse, self.product)

    def test_cannot_submit_without_lines(self):
        empty_po = make_purchase_order(self.tenant, self.supplier, self.warehouse)
        with self.assertRaises(ApplicationError):
            submit_purchase_order(purchase_order=empty_po)

    def test_full_happy_path_lifecycle(self):
        po = submit_purchase_order(purchase_order=self.po, submitted_by=self.owner)
        self.assertEqual(po.status, "submitted")
        po = approve_purchase_order(purchase_order=po, approved_by=self.owner)
        self.assertEqual(po.status, "approved")
        self.assertIsNotNone(po.approved_at)
        po = send_purchase_order(purchase_order=po, sent_by=self.owner)
        self.assertEqual(po.status, "sent")
        self.assertIsNotNone(po.sent_at)

    def test_invalid_transition_rejected(self):
        with self.assertRaises(ApplicationError):
            approve_purchase_order(purchase_order=self.po)  # DRAFT -> APPROVED skips SUBMITTED

    def test_cannot_reopen_cancelled(self):
        po = cancel_purchase_order(purchase_order=self.po, cancelled_by=self.owner)
        self.assertEqual(po.status, "cancelled")
        with self.assertRaises(ApplicationError):
            submit_purchase_order(purchase_order=po)

    def test_cannot_close_before_received(self):
        po = submit_purchase_order(purchase_order=self.po)
        po = approve_purchase_order(purchase_order=po)
        po = send_purchase_order(purchase_order=po)
        with self.assertRaises(ApplicationError):
            close_purchase_order(purchase_order=po)

    def test_cancel_allowed_from_sent(self):
        po = submit_purchase_order(purchase_order=self.po)
        po = approve_purchase_order(purchase_order=po)
        po = send_purchase_order(purchase_order=po)
        po = cancel_purchase_order(purchase_order=po)
        self.assertEqual(po.status, "cancelled")

    def test_lines_locked_once_submitted(self):
        self.po = submit_purchase_order(purchase_order=self.po)
        with self.assertRaises(ApplicationError):
            add_purchase_order_line(purchase_order=self.po, product=self.product, quantity=Decimal("1"), unit_cost=Decimal("1"))

    def test_notes_always_editable_except_terminal(self):
        po = submit_purchase_order(purchase_order=self.po)
        po = update_purchase_order(purchase_order=po, notes="updated note")
        self.assertEqual(po.notes, "updated note")

    def test_commercial_fields_locked_once_submitted(self):
        self.po = submit_purchase_order(purchase_order=self.po)
        other_warehouse = make_warehouse(self.business, name="Second WH", code="WH2")
        with self.assertRaises(ApplicationError):
            update_purchase_order(purchase_order=self.po, warehouse=other_warehouse)

    def test_cannot_modify_cancelled_po(self):
        po = cancel_purchase_order(purchase_order=self.po)
        with self.assertRaises(ApplicationError):
            update_purchase_order(purchase_order=po, notes="x")

"""Phase 12 spec sections 4-9, 44, 61 — SO creation, numbering, anonymous customers, lifecycle."""

from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.customers.services import archive_customer, suspend_customer
from apps.sales.services import (
    add_sales_order_line,
    cancel_sales_order,
    close_sales_order,
    confirm_sales_order,
    create_sales_order,
    update_sales_order,
)

from .factories import make_customer, make_product, make_sales_order, make_so_with_line, make_tenant_with_warehouse, make_warehouse


class SalesOrderCreationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()

    def test_create_anonymous_sales_order(self):
        so = make_sales_order(self.tenant, self.warehouse)
        self.assertIsNone(so.customer_id)
        self.assertEqual(so.customer_name_snapshot, "")
        self.assertTrue(so.order_number.startswith("SO-"))
        self.assertEqual(so.status, "draft")

    def test_create_registered_customer_order_snapshots_customer(self):
        customer = make_customer(self.tenant, first_name="Jane", last_name="Doe", email="jane@example.com", phone="123")
        so = make_sales_order(self.tenant, self.warehouse, customer=customer)
        self.assertEqual(so.customer_name_snapshot, "Jane Doe")
        self.assertEqual(so.customer_email_snapshot, "jane@example.com")

    def test_customer_change_after_order_does_not_affect_snapshot(self):
        customer = make_customer(self.tenant, first_name="Jane", last_name="Doe", email="jane@example.com")
        so = make_sales_order(self.tenant, self.warehouse, customer=customer)
        customer.email = "changed@example.com"
        customer.save(update_fields=["email"])
        so.refresh_from_db()
        self.assertEqual(so.customer_email_snapshot, "jane@example.com")

    def test_order_number_sequential_and_unique(self):
        so1 = make_sales_order(self.tenant, self.warehouse)
        so2 = make_sales_order(self.tenant, self.warehouse)
        suffix1 = int(so1.order_number.rsplit("-", 1)[1])
        suffix2 = int(so2.order_number.rsplit("-", 1)[1])
        self.assertEqual(suffix2, suffix1 + 1)

    def test_suspended_customer_rejected(self):
        customer = make_customer(self.tenant)
        suspend_customer(customer=customer)
        with self.assertRaises(ApplicationError):
            make_sales_order(self.tenant, self.warehouse, customer=customer)

    def test_archived_customer_rejected(self):
        customer = make_customer(self.tenant)
        archive_customer(customer=customer)
        with self.assertRaises(ApplicationError):
            make_sales_order(self.tenant, self.warehouse, customer=customer)

    def test_cross_tenant_customer_rejected(self):
        other_tenant, _, _, other_warehouse = make_tenant_with_warehouse()
        foreign_customer = make_customer(other_tenant)
        with self.assertRaises(ApplicationError):
            create_sales_order(tenant=self.tenant, warehouse=self.warehouse, customer=foreign_customer, currency="NPR", lines=[])

    def test_cross_tenant_warehouse_rejected(self):
        _, _, _, other_warehouse = make_tenant_with_warehouse()
        with self.assertRaises(ApplicationError):
            create_sales_order(tenant=self.tenant, warehouse=other_warehouse, currency="NPR", lines=[])

    def test_billing_and_shipping_address_snapshot(self):
        from apps.customers.services import add_customer_address

        customer = make_customer(self.tenant, first_name="Jane", last_name="Doe")
        add_customer_address(customer=customer, address_type="billing", city="Kathmandu", is_primary=True)
        add_customer_address(customer=customer, address_type="shipping", city="Pokhara", is_primary=True)
        so = make_sales_order(self.tenant, self.warehouse, customer=customer)
        self.assertEqual(so.billing_address_snapshot["city"], "Kathmandu")
        self.assertEqual(so.shipping_address_snapshot["city"], "Pokhara")


class SalesOrderLifecycleTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="SO-LIFE-1", selling_price=Decimal("20"))
        self.so, self.line = make_so_with_line(self.tenant, self.warehouse, self.product)

    def test_cannot_confirm_without_lines(self):
        empty_so = make_sales_order(self.tenant, self.warehouse)
        with self.assertRaises(ApplicationError):
            confirm_sales_order(sales_order=empty_so)

    def test_confirm_reserves_stock_for_every_line(self):
        from apps.inventory.models import ReservationStatus, StockReservation
        from apps.inventory.services import create_opening_stock

        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("100"))
        so = confirm_sales_order(sales_order=self.so, confirmed_by=self.owner)
        self.assertEqual(so.status, "confirmed")
        reservation = StockReservation.objects.get(reference_type="sales_order_line", reference_id=str(self.line.pk))
        self.assertEqual(reservation.status, ReservationStatus.ACTIVE)
        self.assertEqual(reservation.quantity, self.line.quantity)

    def test_confirm_fails_with_insufficient_stock(self):
        with self.assertRaises(ApplicationError):
            confirm_sales_order(sales_order=self.so)

    def test_invalid_transition_rejected(self):
        with self.assertRaises(ApplicationError):
            close_sales_order(sales_order=self.so)  # DRAFT -> CLOSED is invalid

    def test_cancel_draft_order(self):
        so = cancel_sales_order(sales_order=self.so, cancelled_by=self.owner)
        self.assertEqual(so.status, "cancelled")

    def test_cancel_confirmed_order_releases_reservation(self):
        from apps.inventory.models import ReservationStatus, StockReservation
        from apps.inventory.services import create_opening_stock

        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("100"))
        confirm_sales_order(sales_order=self.so, confirmed_by=self.owner)
        cancel_sales_order(sales_order=self.so, cancelled_by=self.owner)

        reservation = StockReservation.objects.get(reference_type="sales_order_line", reference_id=str(self.line.pk))
        self.assertEqual(reservation.status, ReservationStatus.RELEASED)

    def test_cannot_reopen_cancelled(self):
        so = cancel_sales_order(sales_order=self.so)
        with self.assertRaises(ApplicationError):
            confirm_sales_order(sales_order=so)

    def test_lines_locked_once_confirmed(self):
        from apps.inventory.services import create_opening_stock

        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("100"))
        self.so = confirm_sales_order(sales_order=self.so)
        with self.assertRaises(ApplicationError):
            add_sales_order_line(sales_order=self.so, product=self.product, quantity=Decimal("1"))

    def test_notes_always_editable_except_terminal(self):
        so = update_sales_order(sales_order=self.so, notes="updated note")
        self.assertEqual(so.notes, "updated note")

    def test_commercial_fields_locked_once_confirmed(self):
        from apps.inventory.services import create_opening_stock

        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("100"))
        self.so = confirm_sales_order(sales_order=self.so)
        other_warehouse = make_warehouse(self.business, name="Second WH", code="WH2SO")
        with self.assertRaises(ApplicationError):
            update_sales_order(sales_order=self.so, warehouse=other_warehouse)

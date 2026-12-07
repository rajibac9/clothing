from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.inventory.models import InventoryBalance
from apps.payments.models import PaymentStatus
from apps.returns.models import ReturnStatus
from apps.returns.services import (
    add_return_line,
    approve_return,
    cancel_return,
    complete_return,
    create_sales_return,
    receive_return,
    reject_return,
    remove_return_line,
    submit_return,
)

from .factories import make_fulfilled_sales_order, make_product, make_tenant_with_warehouse, system_damaged_reason, system_wrong_item_reason


class CreateSalesReturnTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="RET-1")
        self.sales_order = make_fulfilled_sales_order(self.tenant, self.warehouse, self.product, quantity=Decimal("5"), unit_price=Decimal("20"), actor=self.owner)
        self.so_line = self.sales_order.lines.first()

    def test_return_number_format(self):
        sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        self.assertRegex(sales_return.return_number, r"^RET-\d{4}-\d{6}$")

    def test_defaults_warehouse_from_sales_order(self):
        sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        self.assertEqual(sales_return.warehouse_id, self.warehouse.id)

    def test_add_line_computes_proportional_refund_amount(self):
        sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        line = add_return_line(sales_return=sales_return, sales_order_line=self.so_line, reason=system_damaged_reason(), quantity=Decimal("2"))
        # line_total for 5 units @ 20 = 100; 2/5 of that = 40.
        self.assertEqual(line.refund_amount, Decimal("40.0000"))
        sales_return.refresh_from_db()
        self.assertEqual(sales_return.total_refund_amount, Decimal("40.0000"))

    def test_add_line_claims_returned_quantity_on_sales_order_line(self):
        sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        add_return_line(sales_return=sales_return, sales_order_line=self.so_line, reason=system_damaged_reason(), quantity=Decimal("2"))
        self.so_line.refresh_from_db()
        self.assertEqual(self.so_line.returned_quantity, Decimal("2"))
        self.assertEqual(self.so_line.remaining_returnable_quantity, Decimal("3"))

    def test_cannot_return_more_than_fulfilled(self):
        sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        with self.assertRaises(ApplicationError):
            add_return_line(sales_return=sales_return, sales_order_line=self.so_line, reason=system_damaged_reason(), quantity=Decimal("6"))

    def test_cannot_return_more_than_remaining_across_two_returns(self):
        first = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        add_return_line(sales_return=first, sales_order_line=self.so_line, reason=system_damaged_reason(), quantity=Decimal("4"))
        second = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        with self.assertRaises(ApplicationError):
            add_return_line(sales_return=second, sales_order_line=self.so_line, reason=system_damaged_reason(), quantity=Decimal("2"))

    def test_remove_line_releases_claim(self):
        sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        line = add_return_line(sales_return=sales_return, sales_order_line=self.so_line, reason=system_damaged_reason(), quantity=Decimal("2"))
        remove_return_line(line=line)
        self.so_line.refresh_from_db()
        self.assertEqual(self.so_line.returned_quantity, Decimal("0"))
        sales_return.refresh_from_db()
        self.assertEqual(sales_return.total_refund_amount, Decimal("0"))

    def test_create_with_lines_inline(self):
        sales_return = create_sales_return(
            tenant=self.tenant,
            sales_order=self.sales_order,
            created_by=self.owner,
            lines=[{"sales_order_line": self.so_line, "reason": system_wrong_item_reason(), "quantity": Decimal("1")}],
        )
        self.assertEqual(sales_return.lines.count(), 1)

    def test_cross_tenant_sales_order_rejected(self):
        other_tenant, _, _, _ = make_tenant_with_warehouse()
        with self.assertRaises(ApplicationError):
            create_sales_return(tenant=other_tenant, sales_order=self.sales_order, created_by=self.owner)

    def test_idempotency_key_returns_same_return(self):
        r1 = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner, idempotency_key="retry-1")
        r2 = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner, idempotency_key="retry-1")
        self.assertEqual(r1.pk, r2.pk)


class ReturnLifecycleTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="RET-2")
        self.sales_order = make_fulfilled_sales_order(self.tenant, self.warehouse, self.product, quantity=Decimal("5"), unit_price=Decimal("20"), actor=self.owner)
        self.so_line = self.sales_order.lines.first()
        self.sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        add_return_line(sales_return=self.sales_return, sales_order_line=self.so_line, reason=system_damaged_reason(), quantity=Decimal("2"), is_restockable=False)

    def test_full_happy_path(self):
        submit_return(sales_return=self.sales_return, actor=self.owner)
        self.sales_return.refresh_from_db()
        self.assertEqual(self.sales_return.status, ReturnStatus.REQUESTED)

        approve_return(sales_return=self.sales_return, approved_by=self.owner)
        self.sales_return.refresh_from_db()
        self.assertEqual(self.sales_return.status, ReturnStatus.APPROVED)

        receive_return(sales_return=self.sales_return, received_by=self.owner)
        self.sales_return.refresh_from_db()
        self.assertEqual(self.sales_return.status, ReturnStatus.RECEIVED)

        complete_return(sales_return=self.sales_return, actor=self.owner)
        self.sales_return.refresh_from_db()
        self.assertEqual(self.sales_return.status, ReturnStatus.COMPLETED)

        payment = self.sales_order.payment
        payment.refresh_from_db()
        self.assertEqual(payment.status, PaymentStatus.PARTIALLY_REFUNDED)
        self.assertEqual(payment.amount_refunded, Decimal("40.0000"))

    def test_non_restockable_line_does_not_return_stock(self):
        submit_return(sales_return=self.sales_return, actor=self.owner)
        approve_return(sales_return=self.sales_return, approved_by=self.owner)
        balance_before = InventoryBalance.objects.get(warehouse=self.warehouse, item__product=self.product, item__variant__isnull=True).on_hand_quantity
        receive_return(sales_return=self.sales_return, received_by=self.owner)
        balance_after = InventoryBalance.objects.get(warehouse=self.warehouse, item__product=self.product, item__variant__isnull=True).on_hand_quantity
        self.assertEqual(balance_before, balance_after)

    def test_restockable_line_returns_stock(self):
        line = self.sales_return.lines.first()
        line.is_restockable = True
        line.save(update_fields=["is_restockable"])
        submit_return(sales_return=self.sales_return, actor=self.owner)
        approve_return(sales_return=self.sales_return, approved_by=self.owner)
        balance_before = InventoryBalance.objects.get(warehouse=self.warehouse, item__product=self.product, item__variant__isnull=True).on_hand_quantity
        receive_return(sales_return=self.sales_return, received_by=self.owner)
        balance_after = InventoryBalance.objects.get(warehouse=self.warehouse, item__product=self.product, item__variant__isnull=True).on_hand_quantity
        self.assertEqual(balance_after - balance_before, Decimal("2"))

    def test_cannot_skip_states(self):
        with self.assertRaises(ApplicationError):
            approve_return(sales_return=self.sales_return, approved_by=self.owner)

    def test_reject_requires_reason(self):
        submit_return(sales_return=self.sales_return, actor=self.owner)
        with self.assertRaises(ApplicationError):
            reject_return(sales_return=self.sales_return, rejected_by=self.owner, rejection_reason="")

    def test_reject_releases_claim(self):
        submit_return(sales_return=self.sales_return, actor=self.owner)
        reject_return(sales_return=self.sales_return, rejected_by=self.owner, rejection_reason="Not eligible")
        self.sales_return.refresh_from_db()
        self.assertEqual(self.sales_return.status, ReturnStatus.REJECTED)
        self.so_line.refresh_from_db()
        self.assertEqual(self.so_line.returned_quantity, Decimal("0"))

    def test_cancel_before_received_releases_claim(self):
        cancel_return(sales_return=self.sales_return, cancelled_by=self.owner)
        self.so_line.refresh_from_db()
        self.assertEqual(self.so_line.returned_quantity, Decimal("0"))

    def test_cannot_cancel_after_received(self):
        submit_return(sales_return=self.sales_return, actor=self.owner)
        approve_return(sales_return=self.sales_return, approved_by=self.owner)
        receive_return(sales_return=self.sales_return, received_by=self.owner)
        with self.assertRaises(ApplicationError):
            cancel_return(sales_return=self.sales_return, cancelled_by=self.owner)

    def test_terminal_states_reject_further_transitions(self):
        cancel_return(sales_return=self.sales_return, cancelled_by=self.owner)
        with self.assertRaises(ApplicationError):
            submit_return(sales_return=self.sales_return, actor=self.owner)

    def test_lines_immutable_once_submitted(self):
        self.sales_return = submit_return(sales_return=self.sales_return, actor=self.owner)
        with self.assertRaises(ApplicationError):
            add_return_line(sales_return=self.sales_return, sales_order_line=self.so_line, reason=system_damaged_reason(), quantity=Decimal("1"))

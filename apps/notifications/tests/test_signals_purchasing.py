"""Purchasing alert wiring — spec section 14, 85."""

from decimal import Decimal

from django.test import TestCase

from apps.notifications.choices import NotificationStatus, NotificationType
from apps.notifications.models import Notification
from apps.purchasing.services import approve_purchase_order, cancel_purchase_order, post_goods_receipt, send_purchase_order, submit_purchase_order
from apps.purchasing.tests.factories import make_goods_receipt, make_po_with_line, make_tenant_with_supplier_and_warehouse
from apps.roles.tests.factories import add_member, make_user


class PurchasingAlertTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse, self.supplier = make_tenant_with_supplier_and_warehouse()
        self.manager = make_user("purch_mgr")
        add_member(self.tenant, self.manager, role_codes=["STORE_MANAGER"])
        from apps.products.tests.factories import make_product

        self.product = make_product(self.tenant, selling_price=Decimal("100"))
        self.po, self.line = make_po_with_line(self.tenant, self.supplier, self.warehouse, self.product)

    def test_submitting_a_po_notifies_the_approver_but_not_the_submitter(self):
        submit_purchase_order(purchase_order=self.po, submitted_by=self.owner)
        self.assertTrue(
            Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.PURCHASE_APPROVAL_REQUIRED, status=NotificationStatus.ACTIVE).exists()
        )
        self.assertFalse(Notification.objects.filter(recipient=self.owner, notification_type=NotificationType.PURCHASE_APPROVAL_REQUIRED).exists())

    def test_approving_resolves_the_approval_alert(self):
        submit_purchase_order(purchase_order=self.po, submitted_by=self.owner)
        approve_purchase_order(purchase_order=self.po, approved_by=self.owner)
        alert = Notification.objects.get(recipient=self.manager, notification_type=NotificationType.PURCHASE_APPROVAL_REQUIRED)
        self.assertEqual(alert.status, NotificationStatus.RESOLVED)

    def test_cancelling_a_po_notifies_and_resolves_any_pending_approval(self):
        submit_purchase_order(purchase_order=self.po, submitted_by=self.owner)
        cancel_purchase_order(purchase_order=self.po, cancelled_by=self.owner)
        approval_alert = Notification.objects.get(recipient=self.manager, notification_type=NotificationType.PURCHASE_APPROVAL_REQUIRED)
        self.assertEqual(approval_alert.status, NotificationStatus.RESOLVED)
        self.assertTrue(Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.PURCHASE_CANCELLED).exists())

    def test_posting_a_goods_receipt_notifies(self):
        # Every purchasing service function below RE-FETCHES its own row
        # (select_for_update) and returns that fresh instance rather than
        # mutating the one passed in — each call's return value must be
        # chained forward, exactly like every other caller in this
        # project already does (see apps/purchasing/views/purchase_order.py).
        po = submit_purchase_order(purchase_order=self.po, submitted_by=self.owner)
        po = approve_purchase_order(purchase_order=po, approved_by=self.owner)
        po = send_purchase_order(purchase_order=po, sent_by=self.owner)
        receipt = make_goods_receipt(
            self.tenant, po, lines=[{"purchase_order_line": self.line, "quantity": self.line.quantity}], received_by=self.owner
        )
        post_goods_receipt(receipt=receipt, posted_by=self.owner)
        self.assertTrue(Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.PURCHASE_RECEIVED).exists())

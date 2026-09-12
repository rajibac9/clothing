"""Return/refund alert wiring — spec section 19, 85."""

from decimal import Decimal

from django.test import TestCase

from apps.notifications.choices import NotificationStatus, NotificationType
from apps.notifications.models import Notification
from apps.products.tests.factories import make_product
from apps.returns.services import add_return_line, approve_return, complete_return, create_sales_return, receive_return, submit_return
from apps.returns.tests.factories import make_fulfilled_sales_order, make_return_reason, make_tenant_with_warehouse
from apps.roles.tests.factories import add_member, make_user


class ReturnAlertTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.manager = make_user("returns_mgr")
        add_member(self.tenant, self.manager, role_codes=["SALES_MANAGER"])
        self.product = make_product(self.tenant, selling_price=Decimal("500"))
        self.sales_order = make_fulfilled_sales_order(
            self.tenant, self.warehouse, self.product, quantity=Decimal("50"), unit_price=Decimal("500"), opening_stock=Decimal("100"), actor=self.owner
        )
        self.reason = make_return_reason(self.tenant)
        self.sales_return = create_sales_return(tenant=self.tenant, sales_order=self.sales_order, created_by=self.owner)
        # 50 x 500 = 25,000 — above the default HIGH_VALUE_RETURN threshold (20,000).
        add_return_line(
            sales_return=self.sales_return, sales_order_line=self.sales_order.lines.first(), quantity=Decimal("50"), reason=self.reason
        )

    def test_submitting_a_return_notifies_approver(self):
        submit_return(sales_return=self.sales_return, actor=self.owner)
        self.assertTrue(
            Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.RETURN_APPROVAL_REQUIRED, status=NotificationStatus.ACTIVE).exists()
        )

    def test_high_value_return_also_notifies(self):
        submit_return(sales_return=self.sales_return, actor=self.owner)
        self.assertTrue(
            Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.HIGH_VALUE_RETURN, status=NotificationStatus.ACTIVE).exists()
        )

    def test_approval_resolves_both_alerts(self):
        submit_return(sales_return=self.sales_return, actor=self.owner)
        approve_return(sales_return=self.sales_return, approved_by=self.manager)
        self.assertEqual(
            Notification.objects.get(recipient=self.manager, notification_type=NotificationType.RETURN_APPROVAL_REQUIRED).status,
            NotificationStatus.RESOLVED,
        )
        self.assertEqual(
            Notification.objects.get(recipient=self.manager, notification_type=NotificationType.HIGH_VALUE_RETURN).status,
            NotificationStatus.RESOLVED,
        )

    def test_completion_notifies_refund_completed(self):
        submit_return(sales_return=self.sales_return, actor=self.owner)
        approve_return(sales_return=self.sales_return, approved_by=self.manager)
        receive_return(sales_return=self.sales_return, received_by=self.manager)
        complete_return(sales_return=self.sales_return, actor=self.manager)
        self.assertTrue(Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.REFUND_COMPLETED).exists())

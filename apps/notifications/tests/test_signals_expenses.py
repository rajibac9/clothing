"""Expense alert wiring — spec section 21, 85."""

from decimal import Decimal

from django.test import TestCase

from apps.expenses.services import approve_expense, reject_expense, submit_expense
from apps.expenses.tests.factories import make_expense, make_tenant_with_business
from apps.notifications.choices import NotificationStatus, NotificationType
from apps.notifications.models import Notification
from apps.roles.tests.factories import add_member, make_user


class ExpenseAlertTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.accountant = make_user("expense_accountant")
        add_member(self.tenant, self.accountant, role_codes=["ACCOUNTANT"])
        self.staff = make_user("expense_submitter")
        add_member(self.tenant, self.staff, role_codes=["STORE_MANAGER"])
        self.expense = make_expense(self.tenant, self.business, subtotal=Decimal("500"), created_by=self.staff)

    def test_submitting_notifies_approver_not_submitter(self):
        submit_expense(expense=self.expense, actor=self.staff)
        self.assertTrue(
            Notification.objects.filter(recipient=self.accountant, notification_type=NotificationType.EXPENSE_APPROVAL_REQUIRED, status=NotificationStatus.ACTIVE).exists()
        )
        self.assertFalse(Notification.objects.filter(recipient=self.staff, notification_type=NotificationType.EXPENSE_APPROVAL_REQUIRED).exists())

    def test_approval_resolves_the_alert_and_notifies_the_submitter(self):
        submit_expense(expense=self.expense, actor=self.staff)
        approve_expense(expense=self.expense, actor=self.accountant, tenant=self.tenant)
        alert = Notification.objects.get(recipient=self.accountant, notification_type=NotificationType.EXPENSE_APPROVAL_REQUIRED)
        self.assertEqual(alert.status, NotificationStatus.RESOLVED)
        self.assertTrue(Notification.objects.filter(recipient=self.staff, notification_type=NotificationType.EXPENSE_APPROVED).exists())

    def test_rejection_notifies_the_submitter_with_the_reason(self):
        submit_expense(expense=self.expense, actor=self.staff)
        reject_expense(expense=self.expense, actor=self.accountant, rejection_reason="Missing receipt")
        notification = Notification.objects.get(recipient=self.staff, notification_type=NotificationType.EXPENSE_REJECTED)
        self.assertIn("Missing receipt", notification.message)

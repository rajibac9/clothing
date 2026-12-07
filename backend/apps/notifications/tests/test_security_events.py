"""
Security alerts — spec section 24. Only the two events this ERP's
existing auth infrastructure genuinely supports (see
`apps.accounts.models.LoginEvent` and `AuthService.change_password`/
`reset_password`'s own `update_fields=["password"]` save) — "new
login/device" and generic "suspicious access" are NOT implemented since
no device-fingerprint system exists anywhere in this project.
"""

from django.test import TestCase

from apps.accounts.models import LoginEvent
from apps.accounts.services import AuthService
from apps.notifications.choices import NotificationType
from apps.notifications.models import Notification
from apps.notifications.signals import FAILED_LOGIN_THRESHOLD
from apps.roles.tests.factories import add_member, make_user

from .factories import make_tenant_with_business


class FailedLoginAlertTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.user = make_user("security_user", email="security_user@example.com")
        add_member(self.tenant, self.user, role_codes=["CASHIER"])

    def _record_failure(self):
        LoginEvent.objects.create(user=self.user, email=self.user.email, success=False, reason="bad_password")

    def test_below_threshold_no_alert(self):
        for _ in range(FAILED_LOGIN_THRESHOLD - 1):
            self._record_failure()
        self.assertFalse(Notification.objects.filter(recipient=self.user, notification_type=NotificationType.SECURITY_ALERT).exists())

    def test_at_threshold_creates_a_self_notification(self):
        for _ in range(FAILED_LOGIN_THRESHOLD):
            self._record_failure()
        self.assertTrue(Notification.objects.filter(recipient=self.user, notification_type=NotificationType.SECURITY_ALERT).exists())

    def test_a_success_in_between_resets_the_streak(self):
        for _ in range(FAILED_LOGIN_THRESHOLD - 1):
            self._record_failure()
        LoginEvent.objects.create(user=self.user, email=self.user.email, success=True)
        self._record_failure()
        self.assertFalse(Notification.objects.filter(recipient=self.user, notification_type=NotificationType.SECURITY_ALERT).exists())

    def test_unknown_email_never_notifies_anyone(self):
        for _ in range(FAILED_LOGIN_THRESHOLD):
            LoginEvent.objects.create(user=None, email="nobody@example.com", success=False, reason="no_such_user")
        self.assertFalse(Notification.objects.filter(notification_type=NotificationType.SECURITY_ALERT).exists())

    def test_alert_never_exposes_credentials(self):
        for _ in range(FAILED_LOGIN_THRESHOLD):
            self._record_failure()
        notification = Notification.objects.get(recipient=self.user, notification_type=NotificationType.SECURITY_ALERT)
        self.assertNotIn("password", notification.message.lower())


class PasswordChangedAlertTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.user = make_user("pwd_change_user")  # default password "pass1234!" — see apps.roles.tests.factories.make_user
        add_member(self.tenant, self.user, role_codes=["CASHIER"])

    def test_changing_password_self_notifies(self):
        AuthService.change_password(user=self.user, current_password="pass1234!", new_password="NewPass456!")
        self.assertTrue(Notification.objects.filter(recipient=self.user, notification_type=NotificationType.SECURITY_ALERT).exists())

    def test_alert_never_exposes_the_new_password(self):
        AuthService.change_password(user=self.user, current_password="pass1234!", new_password="NewPass456!")
        notification = Notification.objects.get(recipient=self.user, notification_type=NotificationType.SECURITY_ALERT)
        self.assertNotIn("NewPass456!", notification.message)

    def test_unrelated_save_does_not_notify(self):
        self.user.first_name = "Changed"
        self.user.save(update_fields=["first_name"])
        self.assertFalse(Notification.objects.filter(recipient=self.user, notification_type=NotificationType.SECURITY_ALERT).exists())

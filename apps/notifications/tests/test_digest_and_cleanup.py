"""Digests (spec section 57) and retention/cleanup (spec sections 76-77)."""

from django.test import TestCase
from django.utils import timezone

from apps.notifications.choices import NotificationType
from apps.notifications.constants import CRITICAL_RETENTION_DAYS, DEFAULT_RETENTION_DAYS
from apps.notifications.digest import send_digest_for_tenant
from apps.notifications.events import NotificationEvent, emit_event
from apps.notifications.models import Notification
from apps.notifications.tasks import cleanup_expired_notifications
from apps.roles.tests.factories import add_member, make_user

from .factories import make_notification_settings, make_tenant_with_business


class DigestTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_no_recipients_opted_in_creates_nothing(self):
        count = send_digest_for_tenant(self.tenant, "daily")
        self.assertEqual(count, 0)

    def test_opted_in_authorized_user_gets_a_digest(self):
        manager = make_user("digest_mgr")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        make_notification_settings(self.tenant, manager, daily_digest_enabled=True)
        count = send_digest_for_tenant(self.tenant, "daily")
        self.assertEqual(count, 1)
        notification = Notification.objects.get(recipient=manager, notification_type=NotificationType.DAILY_DIGEST)
        self.assertIn("summary", notification.message.lower())

    def test_opted_in_but_unauthorized_user_gets_nothing(self):
        cashier_without_dashboard = make_user("digest_no_perm")
        # No role at all -> holds no permissions, including reports.dashboard.view.
        make_notification_settings(self.tenant, cashier_without_dashboard, daily_digest_enabled=True)
        count = send_digest_for_tenant(self.tenant, "daily")
        self.assertEqual(count, 0)

    def test_digest_is_idempotent_per_day(self):
        manager = make_user("digest_mgr2")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        make_notification_settings(self.tenant, manager, daily_digest_enabled=True)
        send_digest_for_tenant(self.tenant, "daily")
        second = send_digest_for_tenant(self.tenant, "daily")
        self.assertEqual(second, 0)
        self.assertEqual(Notification.objects.filter(recipient=manager, notification_type=NotificationType.DAILY_DIGEST).count(), 1)


class CleanupTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.user = make_user("cleanup_user")
        add_member(self.tenant, self.user, role_codes=["CASHIER"])

    def _create(self, notification_type, days_old):
        notification = Notification.objects.create(
            tenant=self.tenant, recipient=self.user, notification_type=notification_type,
            title="t", message="m", severity="info", priority="normal",
        )
        old_date = timezone.now() - timezone.timedelta(days=days_old)
        Notification.objects.filter(pk=notification.pk).update(created_at=old_date)
        return notification

    def test_ordinary_notification_past_default_retention_is_removed(self):
        old = self._create(NotificationType.SALE_CANCELLED, DEFAULT_RETENTION_DAYS + 1)
        recent = self._create(NotificationType.SALE_CANCELLED, 1)
        cleanup_expired_notifications()
        self.assertFalse(Notification.objects.filter(pk=old.pk).exists())
        self.assertTrue(Notification.objects.filter(pk=recent.pk).exists())

    def test_critical_notification_survives_default_retention_window(self):
        security_alert = self._create(NotificationType.SECURITY_ALERT, DEFAULT_RETENTION_DAYS + 1)
        cleanup_expired_notifications()
        self.assertTrue(Notification.objects.filter(pk=security_alert.pk).exists())

    def test_critical_notification_removed_after_its_own_longer_retention(self):
        security_alert = self._create(NotificationType.SECURITY_ALERT, CRITICAL_RETENTION_DAYS + 1)
        cleanup_expired_notifications()
        self.assertFalse(Notification.objects.filter(pk=security_alert.pk).exists())

    def test_explicit_expires_at_is_always_honored(self):
        notification = Notification.objects.create(
            tenant=self.tenant, recipient=self.user, notification_type=NotificationType.SALE_CANCELLED,
            title="t", message="m", severity="info", priority="normal",
            expires_at=timezone.now() - timezone.timedelta(minutes=1),
        )
        cleanup_expired_notifications()
        self.assertFalse(Notification.objects.filter(pk=notification.pk).exists())

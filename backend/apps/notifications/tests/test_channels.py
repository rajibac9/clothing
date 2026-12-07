"""
Channel implementations — spec sections 42-46, 78-79, 94.

`emit_event()` schedules the actual email send via `transaction.on_commit`
(spec section 80 — never before the triggering transaction is durable).
A plain `TestCase` wraps each test in an outer atomic block that is
rolled back, not committed, so `on_commit` callbacks never fire on their
own — every test here that needs the ACTUAL send to happen wraps the
call in `self.captureOnCommitCallbacks(execute=True)`, Django's own
sanctioned tool for testing `on_commit` side effects.
"""

from unittest.mock import patch

from django.core import mail
from django.test import TestCase

from apps.notifications.channels.push import PushChannel
from apps.notifications.choices import DeliveryChannel, DeliveryStatus, NotificationType
from apps.notifications.events import NotificationEvent, emit_event
from apps.notifications.models import NotificationDelivery
from apps.notifications.tasks import retry_failed_deliveries
from apps.roles.tests.factories import add_member, make_user

from .factories import make_tenant_with_business

_LOW_STOCK_CONTEXT = {"product_name": "Widget", "sku": "W1", "warehouse_name": "Main", "available_quantity": "1", "reorder_level": "5"}


class InAppChannelTests(TestCase):
    def test_in_app_send_always_succeeds_and_creates_no_delivery_row(self):
        tenant, owner, business = make_tenant_with_business()
        created = emit_event(
            NotificationEvent(
                notification_type=NotificationType.SALE_CANCELLED, tenant=tenant,
                source_event_id="sale_cancelled:in-app-test", context={"order_number": "SO-1"},
            )
        )
        self.assertEqual(len(created), 1)
        self.assertEqual(NotificationDelivery.objects.filter(notification=created[0]).count(), 0)


class PushChannelTests(TestCase):
    def test_push_channel_is_not_implemented(self):
        with self.assertRaises(NotImplementedError):
            PushChannel().send(notification=None)

    def test_push_is_not_an_implemented_channel(self):
        from apps.notifications.constants import IMPLEMENTED_CHANNELS

        self.assertNotIn(DeliveryChannel.PUSH, IMPLEMENTED_CHANNELS)


class EmailChannelTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.manager = make_user("email_channel_mgr")
        add_member(self.tenant, self.manager, role_codes=["INVENTORY_MANAGER"])

    def _emit_low_stock(self, dedup_key):
        return emit_event(
            NotificationEvent(
                notification_type=NotificationType.LOW_STOCK, tenant=self.tenant, dedup_key=dedup_key, context=_LOW_STOCK_CONTEXT
            )
        )

    def test_email_delivery_succeeds_and_lands_in_outbox(self):
        # self.owner (STORE_OWNER) also holds inventory.stock.view, so both
        # it and self.manager (INVENTORY_MANAGER) are legitimate recipients.
        with self.captureOnCommitCallbacks(execute=True):
            created = self._emit_low_stock("low_stock:email-test")
        notification = next(n for n in created if n.recipient_id == self.manager.pk)
        delivery = NotificationDelivery.objects.get(notification=notification, channel=DeliveryChannel.EMAIL)
        self.assertEqual(delivery.status, DeliveryStatus.SENT)
        self.assertEqual(len(mail.outbox), 2)
        self.assertIn([self.manager.email], [m.to for m in mail.outbox])

    def test_email_failure_does_not_lose_the_in_app_notification(self):
        with patch("apps.notifications.channels.email.send_mail", side_effect=RuntimeError("SMTP down")):
            with self.captureOnCommitCallbacks(execute=True):
                created = self._emit_low_stock("low_stock:fail-test")
        notification = created[0]
        self.assertIsNotNone(notification.pk)  # the Notification row itself is untouched by the email failure
        delivery = NotificationDelivery.objects.get(notification=notification)
        self.assertIn(delivery.status, [DeliveryStatus.PENDING, DeliveryStatus.FAILED])
        self.assertIn("SMTP down", delivery.last_error)

    def test_bounded_retries(self):
        from apps.notifications.constants import MAX_DELIVERY_ATTEMPTS

        with patch("apps.notifications.channels.email.send_mail", side_effect=RuntimeError("down")):
            with self.captureOnCommitCallbacks(execute=True):
                created = self._emit_low_stock("low_stock:retry-test")
            delivery = NotificationDelivery.objects.get(notification=created[0])
            for _ in range(MAX_DELIVERY_ATTEMPTS + 2):
                retry_failed_deliveries()
            delivery.refresh_from_db()

        self.assertEqual(delivery.attempts, MAX_DELIVERY_ATTEMPTS)
        self.assertEqual(delivery.status, DeliveryStatus.FAILED)

    def test_retry_eventually_succeeds_once_the_provider_recovers(self):
        with patch("apps.notifications.channels.email.send_mail", side_effect=RuntimeError("down")):
            with self.captureOnCommitCallbacks(execute=True):
                created = self._emit_low_stock("low_stock:recover-test")
        delivery = NotificationDelivery.objects.get(notification=created[0])
        self.assertEqual(delivery.status, DeliveryStatus.PENDING)

        retry_failed_deliveries()  # the provider is "back up" now (no patch active)
        delivery.refresh_from_db()
        self.assertEqual(delivery.status, DeliveryStatus.SENT)

    def test_provider_outage_never_raises_out_of_emit_event(self):
        with patch("apps.notifications.channels.email.send_mail", side_effect=RuntimeError("down")):
            with self.captureOnCommitCallbacks(execute=True):
                created = self._emit_low_stock("low_stock:outage-test")  # must not raise
        self.assertEqual(len(created), 2)

"""Basic notification lifecycle — spec section 88."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.notifications.choices import NotificationType
from apps.notifications.events import NotificationEvent, emit_event
from apps.notifications.models import Notification
from apps.roles.tests.factories import add_member, make_user

from .factories import make_tenant_with_business


class NotificationLifecycleTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.manager = make_user("inv_mgr_notif")
        add_member(self.tenant, self.manager, role_codes=["INVENTORY_MANAGER"])

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _emit_low_stock(self, dedup_key="low_stock:widget-1"):
        return emit_event(
            NotificationEvent(
                notification_type=NotificationType.LOW_STOCK,
                tenant=self.tenant,
                dedup_key=dedup_key,
                entity_type="INVENTORY_BALANCE",
                entity_id="widget-1",
                action_type="VIEW_PRODUCT",
                context={"product_name": "Widget", "sku": "WID-1", "warehouse_name": "Main", "available_quantity": "3", "reorder_level": "5"},
            )
        )

    def test_emit_event_creates_notification_for_authorized_recipient(self):
        # STORE_OWNER (self.owner) holds EVERY non-platform permission
        # (including inventory.stock.view) via its own blanket RBAC
        # grant, so it is ALSO a legitimate recipient here — that is
        # correct RBAC behavior, not a bug (see resolvers.py's own
        # docstring on why this app never role-name-excludes anyone).
        created = self._emit_low_stock()
        self.assertEqual(len(created), 2)
        notification = Notification.objects.get(recipient=self.manager)
        self.assertEqual(notification.notification_type, NotificationType.LOW_STOCK)
        self.assertIn("Widget", notification.message)
        self.assertFalse(notification.is_read)
        self.assertTrue(notification.is_alert)

    def test_emit_event_skips_unauthorized_users(self):
        outsider = make_user("outsider_notif")
        add_member(self.tenant, outsider, role_codes=["CASHIER"])
        self._emit_low_stock()
        self.assertFalse(Notification.objects.filter(recipient=outsider).exists())

    def test_list_notifications(self):
        self._emit_low_stock()
        self.client.force_authenticate(user=self.manager)
        response = self.client.get("/api/v1/notifications/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["type"], NotificationType.LOW_STOCK)

    def test_unread_count(self):
        self._emit_low_stock()
        self.client.force_authenticate(user=self.manager)
        response = self.client.get("/api/v1/notifications/unread-count/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # A plain dict response goes through SuccessEnvelopeMixin ({"success", "data"}).
        self.assertEqual(response.data["data"]["count"], 1)

    def test_mark_read(self):
        notification = self._emit_low_stock()[0]
        self.client.force_authenticate(user=self.manager)
        response = self.client.post(f"/api/v1/notifications/{notification.public_id}/read/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        notification.refresh_from_db()
        self.assertTrue(notification.is_read)
        self.assertIsNotNone(notification.read_at)

    def test_mark_all_read(self):
        self._emit_low_stock(dedup_key="low_stock:a")
        self._emit_low_stock(dedup_key="low_stock:b")
        self.client.force_authenticate(user=self.manager)
        response = self.client.post("/api/v1/notifications/read-all/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(Notification.objects.filter(recipient=self.manager, is_read=False).count(), 0)

    def test_dismiss(self):
        notification = self._emit_low_stock()[0]
        self.client.force_authenticate(user=self.manager)
        response = self.client.post(f"/api/v1/notifications/{notification.public_id}/dismiss/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        notification.refresh_from_db()
        self.assertEqual(notification.status, "dismissed")

    def test_acknowledge_and_resolve(self):
        notification = self._emit_low_stock()[0]
        self.client.force_authenticate(user=self.manager)
        response = self.client.post(f"/api/v1/notifications/{notification.public_id}/acknowledge/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        notification.refresh_from_db()
        self.assertEqual(notification.status, "acknowledged")

        response = self.client.post(f"/api/v1/alerts/{notification.public_id}/resolve/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        notification.refresh_from_db()
        self.assertEqual(notification.status, "resolved")

    def test_pagination(self):
        for i in range(30):
            self._emit_low_stock(dedup_key=f"low_stock:item-{i}")
        self.client.force_authenticate(user=self.manager)
        response = self.client.get("/api/v1/notifications/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 30)
        self.assertLessEqual(len(response.data["results"]), 25)
        self.assertIsNotNone(response.data["next"])

    def test_filter_by_is_read(self):
        self._emit_low_stock(dedup_key="low_stock:x")
        unread_and_read = self._emit_low_stock(dedup_key="low_stock:y")[0]
        self.client.force_authenticate(user=self.manager)
        from apps.notifications import services

        services.mark_read(notification=unread_and_read)
        response = self.client.get("/api/v1/notifications/?is_read=false", **self._headers())
        self.assertEqual(response.data["count"], 1)

    def test_filter_by_severity_and_type(self):
        self._emit_low_stock()
        self.client.force_authenticate(user=self.manager)
        response = self.client.get(f"/api/v1/notifications/?type={NotificationType.LOW_STOCK}", **self._headers())
        self.assertEqual(response.data["count"], 1)
        response = self.client.get("/api/v1/notifications/?severity=critical", **self._headers())
        self.assertEqual(response.data["count"], 0)

    def test_dedup_active_alert_not_duplicated(self):
        self._emit_low_stock()
        self._emit_low_stock()  # same dedup_key — must not create a second row
        self.assertEqual(Notification.objects.filter(recipient=self.manager).count(), 1)

    def test_source_event_id_idempotent(self):
        # Both self.owner (STORE_OWNER) and self.manager (INVENTORY_MANAGER,
        # which also holds sales.order.view) qualify for SALE_CANCELLED.
        event = NotificationEvent(
            notification_type=NotificationType.SALE_CANCELLED, tenant=self.tenant,
            source_event_id="sale_cancelled:so-1", context={"order_number": "SO-1"},
        )
        first = emit_event(event)
        second = emit_event(event)
        self.assertEqual(len(first), 2)
        self.assertEqual(len(second), 0)
        self.assertEqual(Notification.objects.filter(source_event_id="sale_cancelled:so-1").count(), 2)

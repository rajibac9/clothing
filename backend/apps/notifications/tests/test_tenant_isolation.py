"""Mandatory tenant isolation tests — spec section 92, Development Rule 12."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.notifications.choices import NotificationType
from apps.notifications.events import NotificationEvent, emit_event
from apps.notifications.models import Notification
from apps.roles.tests.factories import add_member, make_user

from .factories import make_tenant_with_business


class TenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant_a, self.owner_a, self.business_a = make_tenant_with_business()
        self.tenant_b, self.owner_b, self.business_b = make_tenant_with_business()

    def _emit(self, tenant, dedup_key):
        return emit_event(
            NotificationEvent(
                notification_type=NotificationType.LOW_STOCK, tenant=tenant, dedup_key=dedup_key,
                context={"product_name": "X", "sku": "X", "warehouse_name": "X", "available_quantity": "0", "reorder_level": "5"},
            )
        )

    def test_notifications_never_cross_tenants(self):
        manager_a = make_user("mgr_a")
        add_member(self.tenant_a, manager_a, role_codes=["INVENTORY_MANAGER"])
        manager_b = make_user("mgr_b")
        add_member(self.tenant_b, manager_b, role_codes=["INVENTORY_MANAGER"])

        self._emit(self.tenant_a, "low_stock:a")
        self._emit(self.tenant_b, "low_stock:b")

        self.client.force_authenticate(user=manager_a)
        response = self.client.get("/api/v1/notifications/", HTTP_X_TENANT_ID=str(self.tenant_a.public_id))
        self.assertEqual(response.data["count"], 1)

        self.client.force_authenticate(user=manager_b)
        response = self.client.get("/api/v1/notifications/", HTTP_X_TENANT_ID=str(self.tenant_b.public_id))
        self.assertEqual(response.data["count"], 1)

    def test_cannot_read_another_tenants_notification_by_public_id(self):
        manager_a = make_user("mgr_a2")
        add_member(self.tenant_a, manager_a, role_codes=["INVENTORY_MANAGER"])
        notification_b = self._emit(self.tenant_b, "low_stock:c")[0]

        self.client.force_authenticate(user=manager_a)
        # Malicious payload: a well-formed id belonging to a DIFFERENT tenant.
        response = self.client.get(
            f"/api/v1/notifications/{notification_b.public_id}/", HTTP_X_TENANT_ID=str(self.tenant_a.public_id)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_mark_another_users_notification_read(self):
        manager_a = make_user("mgr_a3")
        add_member(self.tenant_a, manager_a, role_codes=["INVENTORY_MANAGER"])
        other_manager_a = make_user("mgr_a4")
        add_member(self.tenant_a, other_manager_a, role_codes=["INVENTORY_MANAGER"])

        # Both are authorized in the SAME tenant, but each got their OWN row.
        self._emit(self.tenant_a, "low_stock:d")
        notification_for_other = Notification.objects.get(recipient=other_manager_a)

        self.client.force_authenticate(user=manager_a)
        response = self.client.post(
            f"/api/v1/notifications/{notification_for_other.public_id}/read/", HTTP_X_TENANT_ID=str(self.tenant_a.public_id)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_alert_rule_cannot_be_read_cross_tenant(self):
        from apps.notifications.choices import DeliveryChannel
        from apps.notifications.rules import create_alert_rule

        rule = create_alert_rule(
            business=self.business_a, created_by=self.owner_a, name="A's rule",
            event_type=NotificationType.LOW_STOCK, recipient_permission_code="inventory.stock.view",
            channels=[DeliveryChannel.IN_APP],
        )
        self.client.force_authenticate(user=self.owner_b)
        response = self.client.get(
            f"/api/v1/notifications/rules/{rule.public_id}/", HTTP_X_TENANT_ID=str(self.tenant_b.public_id)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

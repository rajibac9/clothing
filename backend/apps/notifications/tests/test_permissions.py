"""RBAC across roles — spec section 91. Notification mailbox endpoints
need no permission beyond auth+tenant (self-scoped, see views/notifications.py);
AlertRule management IS RBAC-gated."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.notifications.choices import DeliveryChannel, NotificationType
from apps.notifications.rules import create_alert_rule
from apps.roles.engine import has_permission
from apps.roles.tests.factories import add_member, make_user

from .factories import make_tenant_with_business


class NotificationRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_every_role_can_read_their_own_mailbox(self):
        for role in ["CASHIER", "STORE_MANAGER", "INVENTORY_MANAGER", "SALES_MANAGER", "ACCOUNTANT"]:
            user = make_user(f"mailbox_{role.lower()}")
            add_member(self.tenant, user, role_codes=[role])
            self.client.force_authenticate(user=user)
            response = self.client.get("/api/v1/notifications/", **self._headers())
            self.assertEqual(response.status_code, status.HTTP_200_OK, role)

    def test_unauthenticated_denied(self):
        response = self.client.get("/api/v1/notifications/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_missing_tenant_context_denied(self):
        user = make_user("no_tenant_ctx")
        add_member(self.tenant, user, role_codes=["CASHIER"])
        self.client.force_authenticate(user=user)
        response = self.client.get("/api/v1/notifications/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_permission_matrix_for_rule_management(self):
        expectations = {
            "STORE_OWNER": True, "STORE_MANAGER": True, "INVENTORY_MANAGER": False,
            "SALES_MANAGER": False, "ACCOUNTANT": False, "CASHIER": False,
        }
        for role, expected in expectations.items():
            user = make_user(f"rulecheck_{role.lower()}")
            add_member(self.tenant, user, role_codes=[role])
            self.assertEqual(has_permission(user, self.tenant, "notifications.rule.create"), expected, role)

    def test_accountant_holds_manage_for_critical_alerts(self):
        accountant = make_user("accountant_notif")
        add_member(self.tenant, accountant, role_codes=["ACCOUNTANT"])
        self.assertTrue(has_permission(accountant, self.tenant, "notifications.notification.manage"))

    def test_cashier_does_not_hold_manage(self):
        cashier = make_user("cashier_notif_manage")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.assertFalse(has_permission(cashier, self.tenant, "notifications.notification.manage"))

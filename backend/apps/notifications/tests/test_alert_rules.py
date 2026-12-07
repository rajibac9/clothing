"""AlertRule model validation, resolution, and CRUD API — spec sections 29-31, 82-84."""

from decimal import Decimal

from django.core.exceptions import ValidationError
from rest_framework import status
from rest_framework.test import APITestCase

from apps.notifications.choices import DeliveryChannel, NotificationType, RuleComparison
from apps.notifications.models import AlertRule
from apps.notifications.rules import create_alert_rule, evaluate_condition, is_in_cooldown, resolve_effective_rule
from apps.roles.tests.factories import add_member, make_user

from .factories import make_tenant_with_business


class RuleResolutionTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_falls_back_to_built_in_default(self):
        rule = resolve_effective_rule(tenant=self.tenant, event_type=NotificationType.LOW_STOCK)
        self.assertIsNotNone(rule)
        self.assertEqual(rule.source, "default")
        self.assertEqual(rule.permission_code, "inventory.stock.view")

    def test_custom_rule_overrides_default(self):
        create_alert_rule(
            business=self.business, created_by=self.owner, name="Custom Low Stock",
            event_type=NotificationType.LOW_STOCK, severity="critical", priority="urgent",
            recipient_permission_code="inventory.stock.view", channels=[DeliveryChannel.IN_APP], cooldown_minutes=5,
        )
        rule = resolve_effective_rule(tenant=self.tenant, event_type=NotificationType.LOW_STOCK)
        self.assertEqual(rule.source, "custom")
        self.assertEqual(rule.severity, "critical")

    def test_inactive_rule_disables_the_alert_entirely(self):
        create_alert_rule(
            business=self.business, created_by=self.owner, name="Disabled",
            event_type=NotificationType.LOW_STOCK, is_active=False,
            recipient_permission_code="inventory.stock.view", channels=[DeliveryChannel.IN_APP],
        )
        rule = resolve_effective_rule(tenant=self.tenant, event_type=NotificationType.LOW_STOCK)
        self.assertIsNone(rule)

    def test_unknown_permission_code_rejected(self):
        rule = AlertRule(
            business=self.business, name="Bad", event_type=NotificationType.LOW_STOCK,
            recipient_permission_code="not.a.real.permission", channels=[DeliveryChannel.IN_APP],
        )
        with self.assertRaises(ValidationError):
            rule.full_clean()

    def test_unimplemented_channel_rejected(self):
        rule = AlertRule(
            business=self.business, name="Bad Channel", event_type=NotificationType.LOW_STOCK,
            recipient_permission_code="inventory.stock.view", channels=[DeliveryChannel.SMS],
        )
        with self.assertRaises(ValidationError):
            rule.full_clean()

    def test_empty_channels_rejected(self):
        rule = AlertRule(
            business=self.business, name="No Channels", event_type=NotificationType.LOW_STOCK,
            recipient_permission_code="inventory.stock.view", channels=[],
        )
        with self.assertRaises(ValidationError):
            rule.full_clean()

    def test_one_rule_per_event_per_business(self):
        create_alert_rule(
            business=self.business, created_by=self.owner, name="First",
            event_type=NotificationType.LOW_STOCK, recipient_permission_code="inventory.stock.view",
            channels=[DeliveryChannel.IN_APP],
        )
        with self.assertRaises(Exception):
            AlertRule.objects.create(
                business=self.business, name="Second", event_type=NotificationType.LOW_STOCK,
                recipient_permission_code="inventory.stock.view", channels=[DeliveryChannel.IN_APP],
            )


class ConditionEvaluationTests(APITestCase):
    def test_no_threshold_is_always_significant(self):
        self.assertTrue(evaluate_condition(value=None, comparison=RuleComparison.GTE, threshold=None))

    def test_gte(self):
        self.assertTrue(evaluate_condition(value=Decimal("100"), comparison=RuleComparison.GTE, threshold=Decimal("100")))
        self.assertFalse(evaluate_condition(value=Decimal("99"), comparison=RuleComparison.GTE, threshold=Decimal("100")))

    def test_lte(self):
        self.assertTrue(evaluate_condition(value=Decimal("1"), comparison=RuleComparison.LTE, threshold=Decimal("1")))
        self.assertFalse(evaluate_condition(value=Decimal("2"), comparison=RuleComparison.LTE, threshold=Decimal("1")))


class CooldownTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_no_cooldown_when_no_dedup_key(self):
        self.assertFalse(is_in_cooldown(tenant=self.tenant, dedup_key="", cooldown_minutes=15))

    def test_cooldown_active_right_after_a_notification(self):
        from apps.notifications.events import NotificationEvent, emit_event

        emit_event(
            NotificationEvent(
                notification_type=NotificationType.PAYMENT_FAILED, tenant=self.tenant,
                dedup_key="payment_failed:txn-1", context={"amount": "10", "currency": "NPR"},
            )
        )
        self.assertTrue(is_in_cooldown(tenant=self.tenant, dedup_key="payment_failed:txn-1", cooldown_minutes=15))


class AlertRuleAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.manager = make_user("store_mgr_rules")
        add_member(self.tenant, self.manager, role_codes=["STORE_MANAGER"])

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_manager_can_create_and_view_rules(self):
        self.client.force_authenticate(user=self.manager)
        payload = {
            "name": "Custom Low Stock", "event_type": NotificationType.LOW_STOCK,
            "recipient_permission_code": "inventory.stock.view", "channels": [DeliveryChannel.IN_APP],
        }
        response = self.client.post("/api/v1/notifications/rules/", payload, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

        response = self.client.get("/api/v1/notifications/rules/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)

    def test_manager_cannot_delete_rule(self):
        rule = create_alert_rule(
            business=self.business, created_by=self.owner, name="X", event_type=NotificationType.LOW_STOCK,
            recipient_permission_code="inventory.stock.view", channels=[DeliveryChannel.IN_APP],
        )
        self.client.force_authenticate(user=self.manager)
        response = self.client.delete(f"/api/v1/notifications/rules/{rule.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_cannot_view_rules(self):
        cashier = make_user("cashier_rules")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.get("/api/v1/notifications/rules/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_owner_can_delete_rule(self):
        rule = create_alert_rule(
            business=self.business, created_by=self.owner, name="X", event_type=NotificationType.LOW_STOCK,
            recipient_permission_code="inventory.stock.view", channels=[DeliveryChannel.IN_APP],
        )
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/notifications/rules/{rule.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

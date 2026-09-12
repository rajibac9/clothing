"""Preferences — spec sections 32-33, 56, 59-60."""

from datetime import time

from rest_framework import status
from rest_framework.test import APITestCase

from apps.notifications.choices import DeliveryChannel, NotificationType
from apps.notifications.models import NotificationSettings
from apps.notifications.services import get_effective_channels
from apps.roles.tests.factories import add_member, make_user

from .factories import make_tenant_with_business, make_type_preference


class EffectiveChannelsTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.user = make_user("pref_user")
        add_member(self.tenant, self.user, role_codes=["INVENTORY_MANAGER"])

    def test_default_uses_rule_channels_when_no_preference_set(self):
        channels = get_effective_channels(
            tenant=self.tenant, user=self.user, notification_type=NotificationType.LOW_STOCK,
            rule_channels=[DeliveryChannel.IN_APP, DeliveryChannel.EMAIL],
        )
        self.assertEqual(channels, {DeliveryChannel.IN_APP, DeliveryChannel.EMAIL})

    def test_user_can_turn_off_email_for_a_type(self):
        make_type_preference(self.tenant, self.user, NotificationType.LOW_STOCK, email_enabled=False)
        channels = get_effective_channels(
            tenant=self.tenant, user=self.user, notification_type=NotificationType.LOW_STOCK,
            rule_channels=[DeliveryChannel.IN_APP, DeliveryChannel.EMAIL],
        )
        self.assertEqual(channels, {DeliveryChannel.IN_APP})

    def test_critical_type_keeps_in_app_even_if_user_disables_it(self):
        make_type_preference(self.tenant, self.user, NotificationType.SECURITY_ALERT, in_app_enabled=False, email_enabled=False)
        channels = get_effective_channels(
            tenant=self.tenant, user=self.user, notification_type=NotificationType.SECURITY_ALERT,
            rule_channels=[DeliveryChannel.IN_APP, DeliveryChannel.EMAIL],
        )
        self.assertIn(DeliveryChannel.IN_APP, channels)


class QuietHoursTests(APITestCase):
    def test_simple_window(self):
        settings_row = NotificationSettings(quiet_hours_enabled=True, quiet_hours_start=time(22, 0), quiet_hours_end=time(7, 0))
        self.assertTrue(settings_row.in_quiet_hours(time(23, 0)))
        self.assertTrue(settings_row.in_quiet_hours(time(3, 0)))
        self.assertFalse(settings_row.in_quiet_hours(time(12, 0)))

    def test_disabled_is_never_quiet(self):
        settings_row = NotificationSettings(quiet_hours_enabled=False, quiet_hours_start=time(22, 0), quiet_hours_end=time(7, 0))
        self.assertFalse(settings_row.in_quiet_hours(time(23, 0)))


class PreferencesAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.user = make_user("pref_api_user")
        add_member(self.tenant, self.user, role_codes=["CASHIER"])

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_get_creates_default_settings_lazily(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get("/api/v1/notifications/preferences/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["settings"]["language"], "en")
        self.assertEqual(response.data["data"]["type_preferences"], [])

    def test_patch_settings(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.patch(
            "/api/v1/notifications/preferences/", {"quiet_hours_enabled": True, "quiet_hours_start": "22:00", "quiet_hours_end": "07:00"},
            format="json", **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        settings_row = NotificationSettings.objects.get(tenant=self.tenant, user=self.user)
        self.assertTrue(settings_row.quiet_hours_enabled)

    def test_put_type_preference(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.put(
            f"/api/v1/notifications/preferences/{NotificationType.LOW_STOCK}/",
            {"email_enabled": False}, format="json", **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data["data"]["email_enabled"])

    def test_put_unknown_type_rejected(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.put(
            "/api/v1/notifications/preferences/not_a_real_type/", {"email_enabled": False}, format="json", **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_preferences_are_per_tenant(self):
        tenant_b, owner_b, business_b = make_tenant_with_business()
        add_member(tenant_b, self.user, role_codes=["CASHIER"])
        self.client.force_authenticate(user=self.user)
        self.client.patch(
            "/api/v1/notifications/preferences/", {"language": "ne"}, format="json", **self._headers(),
        )
        response = self.client.get("/api/v1/notifications/preferences/", HTTP_X_TENANT_ID=str(tenant_b.public_id))
        self.assertEqual(response.data["data"]["settings"]["language"], "en")  # unaffected by tenant A's own setting

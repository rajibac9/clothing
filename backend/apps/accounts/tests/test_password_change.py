from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.cookies import REFRESH_COOKIE_NAME

from .factories import make_user

CURRENT_PASSWORD = "Str0ng-Erp-Passw0rd!"
NEW_PASSWORD = "Ev3n-Str0nger-Pass!"


class PasswordChangeTests(APITestCase):
    def setUp(self):
        cache.clear()  # login (called via _login()) is throttled — see test_registration.py's setUp
        self.user = make_user("change_target", password=CURRENT_PASSWORD)

    def _login(self):
        response = self.client.post(
            "/api/v1/auth/login/", {"email": self.user.email, "password": CURRENT_PASSWORD}, format="json"
        )
        return response.data["data"]["access"], response.cookies[REFRESH_COOKIE_NAME].value

    def test_requires_authentication(self):
        response = self.client.post(
            "/api/v1/auth/password/change/",
            {"current_password": CURRENT_PASSWORD, "new_password": NEW_PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_correct_current_password_succeeds(self):
        access, _ = self._login()
        response = self.client.post(
            "/api/v1/auth/password/change/",
            {"current_password": CURRENT_PASSWORD, "new_password": NEW_PASSWORD},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {access}",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(NEW_PASSWORD))

    def test_incorrect_current_password_is_rejected(self):
        access, _ = self._login()
        response = self.client.post(
            "/api/v1/auth/password/change/",
            {"current_password": "totally-wrong", "new_password": NEW_PASSWORD},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {access}",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(CURRENT_PASSWORD))

    def test_weak_new_password_is_rejected(self):
        access, _ = self._login()
        response = self.client.post(
            "/api/v1/auth/password/change/",
            {"current_password": CURRENT_PASSWORD, "new_password": "123"},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {access}",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_change_revokes_existing_refresh_sessions(self):
        access, refresh_value = self._login()
        self.client.post(
            "/api/v1/auth/password/change/",
            {"current_password": CURRENT_PASSWORD, "new_password": NEW_PASSWORD},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {access}",
        )
        self.client.cookies[REFRESH_COOKIE_NAME] = refresh_value
        response = self.client.post("/api/v1/auth/token/refresh/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_frontend_cannot_bypass_current_password_check(self):
        """The endpoint must always verify current_password server-side —
        an authenticated request alone is not sufficient."""
        access, _ = self._login()
        response = self.client.post(
            "/api/v1/auth/password/change/",
            {"new_password": NEW_PASSWORD},  # current_password omitted entirely
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {access}",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.user.refresh_from_db()
        self.assertFalse(self.user.check_password(NEW_PASSWORD))

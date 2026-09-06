from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.cookies import REFRESH_COOKIE_NAME
from apps.accounts.models import LoginEvent

from .factories import make_inactive_user, make_suspended_user, make_user


class LoginTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.password = "Str0ng-Erp-Passw0rd!"
        self.user = make_user("login_user", password=self.password)

    def test_valid_login_succeeds(self):
        response = self.client.post(
            "/api/v1/auth/login/", {"email": self.user.email, "password": self.password}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["message"], "Login successful.")
        self.assertIn("access", response.data["data"])
        self.assertEqual(response.data["data"]["user"]["email"], self.user.email)

    def test_login_issues_a_refresh_cookie_not_a_body_token(self):
        response = self.client.post(
            "/api/v1/auth/login/", {"email": self.user.email, "password": self.password}, format="json"
        )
        self.assertIn(REFRESH_COOKIE_NAME, response.cookies)
        self.assertTrue(response.cookies[REFRESH_COOKIE_NAME]["httponly"])
        self.assertNotIn("refresh", response.data["data"])
        self.assertNotIn(response.cookies[REFRESH_COOKIE_NAME].value, str(response.data))

    def test_invalid_password_is_rejected_generically(self):
        response = self.client.post(
            "/api/v1/auth/login/", {"email": self.user.email, "password": "wrong-password"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["message"], "Invalid email or password.")

    def test_unknown_email_is_rejected_with_the_same_generic_message(self):
        response = self.client.post(
            "/api/v1/auth/login/", {"email": "nobody@example.com", "password": "whatever"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["message"], "Invalid email or password.")

    def test_inactive_user_cannot_login(self):
        user = make_inactive_user("inactive_user", password=self.password)
        response = self.client.post(
            "/api/v1/auth/login/", {"email": user.email, "password": self.password}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertNotEqual(response.data["message"], "Invalid email or password.")

    def test_suspended_user_cannot_login(self):
        user = make_suspended_user("suspended_user", password=self.password)
        response = self.client.post(
            "/api/v1/auth/login/", {"email": user.email, "password": self.password}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("suspended", response.data["message"].lower())

    def test_successful_login_records_a_login_event(self):
        self.client.post("/api/v1/auth/login/", {"email": self.user.email, "password": self.password}, format="json")
        event = LoginEvent.objects.filter(user=self.user, success=True).latest("created_at")
        self.assertEqual(event.email, self.user.email)
        self.assertTrue(event.jti)

    def test_failed_login_records_a_login_event_without_storing_the_password(self):
        attempted_password = "wR0ng-Attempt-9x!"
        self.client.post(
            "/api/v1/auth/login/", {"email": self.user.email, "password": attempted_password}, format="json"
        )
        event = LoginEvent.objects.filter(user=self.user, success=False).latest("created_at")
        self.assertEqual(event.reason, "bad_password")
        for field in ("email", "reason", "user_agent", "ip_address", "jti"):
            self.assertNotIn(attempted_password, str(getattr(event, field)))

    def test_login_updates_last_login(self):
        self.assertIsNone(self.user.last_login)
        self.client.post("/api/v1/auth/login/", {"email": self.user.email, "password": self.password}, format="json")
        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.last_login)

    def test_login_throttled(self):
        for _ in range(11):
            response = self.client.post(
                "/api/v1/auth/login/", {"email": self.user.email, "password": "wrong"}, format="json"
            )
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

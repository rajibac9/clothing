import time

from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken

from apps.accounts.cookies import REFRESH_COOKIE_NAME
from apps.accounts.tokens import make_password_reset_token

from .factories import make_user

STRONG_PASSWORD = "Str0ng-Erp-Passw0rd!"
ANOTHER_STRONG_PASSWORD = "An0ther-Str0ng-Pass!"


class PasswordForgotTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = make_user("forgot_target", password=STRONG_PASSWORD)

    def test_forgot_password_sends_email_for_known_account(self):
        response = self.client.post("/api/v1/auth/password/forgot/", {"email": self.user.email}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)

    def test_unknown_email_returns_the_same_safe_response(self):
        known = self.client.post("/api/v1/auth/password/forgot/", {"email": self.user.email}, format="json")
        mail.outbox.clear()
        unknown = self.client.post(
            "/api/v1/auth/password/forgot/", {"email": "no-account@example.com"}, format="json"
        )
        self.assertEqual(known.status_code, unknown.status_code)
        self.assertEqual(known.data["message"], unknown.data["message"])
        self.assertEqual(len(mail.outbox), 0, "no email should be sent for an unknown address")

    def test_forgot_password_rate_limited(self):
        for _ in range(6):
            response = self.client.post("/api/v1/auth/password/forgot/", {"email": self.user.email}, format="json")
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)


class PasswordResetTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = make_user("reset_target", password=STRONG_PASSWORD)

    def test_valid_reset_changes_the_password(self):
        token = make_password_reset_token(self.user)
        response = self.client.post(
            "/api/v1/auth/password/reset/", {"token": token, "new_password": ANOTHER_STRONG_PASSWORD}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(ANOTHER_STRONG_PASSWORD))

    def test_invalid_token_is_rejected(self):
        response = self.client.post(
            "/api/v1/auth/password/reset/", {"token": "garbage", "new_password": ANOTHER_STRONG_PASSWORD}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    @override_settings(AUTH_PASSWORD_RESET_TOKEN_TIMEOUT=1)
    def test_expired_token_is_rejected(self):
        token = make_password_reset_token(self.user)
        time.sleep(2)
        response = self.client.post(
            "/api/v1/auth/password/reset/", {"token": token, "new_password": ANOTHER_STRONG_PASSWORD}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_token_cannot_be_reused_after_a_successful_reset(self):
        token = make_password_reset_token(self.user)
        first = self.client.post(
            "/api/v1/auth/password/reset/", {"token": token, "new_password": ANOTHER_STRONG_PASSWORD}, format="json"
        )
        second = self.client.post(
            "/api/v1/auth/password/reset/", {"token": token, "new_password": "Yet-An0ther-Pass!"}, format="json"
        )
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST)

    def test_weak_new_password_is_rejected(self):
        token = make_password_reset_token(self.user)
        response = self.client.post("/api/v1/auth/password/reset/", {"token": token, "new_password": "123"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_reset_revokes_existing_sessions(self):
        login = self.client.post(
            "/api/v1/auth/login/", {"email": self.user.email, "password": STRONG_PASSWORD}, format="json"
        )
        refresh_value = login.cookies[REFRESH_COOKIE_NAME].value

        token = make_password_reset_token(self.user)
        self.client.post(
            "/api/v1/auth/password/reset/", {"token": token, "new_password": ANOTHER_STRONG_PASSWORD}, format="json"
        )

        self.client.cookies[REFRESH_COOKIE_NAME] = refresh_value
        response = self.client.post("/api/v1/auth/token/refresh/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_reset_does_not_log_the_user_in(self):
        token = make_password_reset_token(self.user)
        response = self.client.post(
            "/api/v1/auth/password/reset/", {"token": token, "new_password": ANOTHER_STRONG_PASSWORD}, format="json"
        )
        self.assertNotIn("access", str(response.data))
        self.assertEqual(OutstandingToken.objects.filter(user=self.user).count(), 0)

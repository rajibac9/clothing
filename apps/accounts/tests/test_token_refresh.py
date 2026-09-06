from datetime import timedelta

from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from apps.accounts.cookies import REFRESH_COOKIE_NAME

from .factories import make_user


class TokenTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.password = "Str0ng-Erp-Passw0rd!"
        self.user = make_user("token_user", password=self.password)

    def _login(self):
        response = self.client.post(
            "/api/v1/auth/login/", {"email": self.user.email, "password": self.password}, format="json"
        )
        return response.data["data"]["access"], response.cookies[REFRESH_COOKIE_NAME].value

    def test_valid_access_token_grants_access_to_protected_endpoint(self):
        access, _ = self._login()
        response = self.client.get("/api/v1/auth/me/", HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_expired_access_token_is_rejected(self):
        token = AccessToken.for_user(self.user)
        token.set_exp(lifetime=timedelta(seconds=-1))
        response = self.client.get("/api/v1/auth/me/", HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_malformed_token_is_rejected(self):
        response = self.client.get("/api/v1/auth/me/", HTTP_AUTHORIZATION="Bearer not-a-real-token")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_missing_credentials_returns_401(self):
        response = self.client.get("/api/v1/auth/me/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_refresh_returns_a_new_access_token(self):
        _, refresh_value = self._login()
        self.client.cookies[REFRESH_COOKIE_NAME] = refresh_value
        response = self.client.post("/api/v1/auth/token/refresh/")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertIn("access", response.data["data"])

    def test_refresh_rotates_the_refresh_cookie(self):
        _, refresh_value = self._login()
        self.client.cookies[REFRESH_COOKIE_NAME] = refresh_value
        response = self.client.post("/api/v1/auth/token/refresh/")
        new_refresh_value = response.cookies[REFRESH_COOKIE_NAME].value
        self.assertNotEqual(new_refresh_value, refresh_value)

    def test_reusing_a_rotated_refresh_token_is_rejected(self):
        """The old refresh token is blacklisted the moment it's used to
        rotate — replaying it must fail even though it hasn't naturally expired."""
        _, refresh_value = self._login()
        self.client.cookies[REFRESH_COOKIE_NAME] = refresh_value
        self.client.post("/api/v1/auth/token/refresh/")  # consumes + rotates it

        self.client.cookies[REFRESH_COOKIE_NAME] = refresh_value  # try the OLD one again
        response = self.client.post("/api/v1/auth/token/refresh/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_refresh_without_cookie_is_rejected(self):
        response = self.client.post("/api/v1/auth/token/refresh/")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_revoked_refresh_token_cannot_be_used(self):
        _, refresh_value = self._login()
        RefreshToken(refresh_value).blacklist()

        self.client.cookies[REFRESH_COOKIE_NAME] = refresh_value
        response = self.client.post("/api/v1/auth/token/refresh/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_token_refresh_throttled(self):
        _, refresh_value = self._login()
        self.client.cookies[REFRESH_COOKIE_NAME] = refresh_value
        for _ in range(31):
            response = self.client.post("/api/v1/auth/token/refresh/")
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

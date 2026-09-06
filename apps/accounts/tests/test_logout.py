from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from apps.accounts.cookies import REFRESH_COOKIE_NAME

from .factories import make_user


class LogoutTests(APITestCase):
    def setUp(self):
        cache.clear()  # login (called via _login()) is throttled — see test_registration.py's setUp
        self.password = "Str0ng-Erp-Passw0rd!"
        self.user = make_user("logout_user", password=self.password)

    def _login(self):
        response = self.client.post(
            "/api/v1/auth/login/", {"email": self.user.email, "password": self.password}, format="json"
        )
        return response.data["data"]["access"], response.cookies[REFRESH_COOKIE_NAME].value

    def test_logout_requires_authentication(self):
        response = self.client.post("/api/v1/auth/logout/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_successful_logout(self):
        access, refresh_value = self._login()
        response = self.client.post("/api/v1/auth/logout/", HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_logout_blacklists_the_refresh_token(self):
        access, refresh_value = self._login()
        self.client.cookies[REFRESH_COOKIE_NAME] = refresh_value
        self.client.post("/api/v1/auth/logout/", HTTP_AUTHORIZATION=f"Bearer {access}")

        outstanding = OutstandingToken.objects.get(user=self.user)
        self.assertTrue(BlacklistedToken.objects.filter(token=outstanding).exists())

        # The now-revoked refresh token can no longer mint a new access token.
        self.client.cookies[REFRESH_COOKIE_NAME] = refresh_value
        refresh_response = self.client.post("/api/v1/auth/token/refresh/")
        self.assertEqual(refresh_response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_clears_the_refresh_cookie(self):
        access, refresh_value = self._login()
        self.client.cookies[REFRESH_COOKIE_NAME] = refresh_value
        response = self.client.post("/api/v1/auth/logout/", HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(response.cookies[REFRESH_COOKIE_NAME].value, "")

    def test_logout_all_devices_revokes_every_session(self):
        access1, refresh1 = self._login()
        self.client.cookies.clear()
        access2, refresh2 = self._login()

        self.client.post(
            "/api/v1/auth/logout/", {"all_devices": True}, format="json", HTTP_AUTHORIZATION=f"Bearer {access2}"
        )

        for refresh_value in (refresh1, refresh2):
            self.client.cookies[REFRESH_COOKIE_NAME] = refresh_value
            response = self.client.post("/api/v1/auth/token/refresh/")
            self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

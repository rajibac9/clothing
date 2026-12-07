"""
Phase 03 spec section 54 — explicit security checks, gathered in one
place even where a specific angle is also covered incidentally elsewhere.
"""

from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase

from .factories import make_suspended_user, make_user

PASSWORD = "Str0ng-Erp-Passw0rd!"


class AccountEnumerationTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = make_user("enum_target", password=PASSWORD)

    def test_login_error_identical_for_unknown_email_and_wrong_password(self):
        wrong_password = self.client.post(
            "/api/v1/auth/login/", {"email": self.user.email, "password": "wrong"}, format="json"
        )
        unknown_email = self.client.post(
            "/api/v1/auth/login/", {"email": "totally-unknown@example.com", "password": "wrong"}, format="json"
        )
        self.assertEqual(wrong_password.status_code, unknown_email.status_code)
        self.assertEqual(wrong_password.data["message"], unknown_email.data["message"])

    def test_forgot_password_response_identical_for_known_and_unknown_email(self):
        known = self.client.post("/api/v1/auth/password/forgot/", {"email": self.user.email}, format="json")
        unknown = self.client.post(
            "/api/v1/auth/password/forgot/", {"email": "totally-unknown@example.com"}, format="json"
        )
        self.assertEqual(known.status_code, unknown.status_code)
        self.assertEqual(known.data, unknown.data)

    def test_resend_verification_response_identical_for_known_and_unknown_email(self):
        known = self.client.post("/api/v1/auth/email/resend/", {"email": self.user.email}, format="json")
        unknown = self.client.post(
            "/api/v1/auth/email/resend/", {"email": "totally-unknown@example.com"}, format="json"
        )
        self.assertEqual(known.status_code, unknown.status_code)
        self.assertEqual(known.data, unknown.data)


class BruteForceProtectionTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = make_user("bruteforce_target", password=PASSWORD)

    def test_repeated_failed_logins_eventually_throttled(self):
        statuses = []
        for _ in range(15):
            response = self.client.post(
                "/api/v1/auth/login/", {"email": self.user.email, "password": "guess"}, format="json"
            )
            statuses.append(response.status_code)
        self.assertIn(status.HTTP_429_TOO_MANY_REQUESTS, statuses)


class SensitiveDataExposureTests(APITestCase):
    def setUp(self):
        cache.clear()  # login is throttled — see test_registration.py's setUp
        self.user = make_user("exposure_target", password=PASSWORD)

    def test_login_response_never_contains_password_hash(self):
        response = self.client.post(
            "/api/v1/auth/login/", {"email": self.user.email, "password": PASSWORD}, format="json"
        )
        self.assertNotIn(self.user.password, str(response.data))

    def test_login_response_never_contains_the_refresh_token_in_the_body(self):
        response = self.client.post(
            "/api/v1/auth/login/", {"email": self.user.email, "password": PASSWORD}, format="json"
        )
        self.assertNotIn("refresh", response.data["data"])

    def test_me_response_never_contains_password_hash(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get("/api/v1/auth/me/")
        self.assertNotIn(self.user.password, str(response.data))


class SuspendedUserSecurityTests(APITestCase):
    def test_suspended_user_login_is_denied(self):
        cache.clear()
        user = make_suspended_user("suspended_security", password=PASSWORD)
        response = self.client.post(
            "/api/v1/auth/login/", {"email": user.email, "password": PASSWORD}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_suspending_a_user_immediately_invalidates_their_existing_access_token(self):
        """`status` keeps `User.is_active` in sync (see models.py), and
        simplejwt's JWTAuthentication checks `is_active` on every request
        (not just at token-issue time) — so suspension takes effect
        immediately, not just for the next login attempt."""
        cache.clear()
        user = make_user("suspend_after_login", password=PASSWORD)
        login = self.client.post("/api/v1/auth/login/", {"email": user.email, "password": PASSWORD}, format="json")
        access = login.data["data"]["access"]

        me_before = self.client.get("/api/v1/auth/me/", HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(me_before.status_code, status.HTTP_200_OK)

        user.status = "suspended"
        user.save(update_fields=["status"])

        me_after = self.client.get("/api/v1/auth/me/", HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(me_after.status_code, status.HTTP_401_UNAUTHORIZED)

from datetime import timedelta

from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.tokens import make_email_verification_token

from .factories import make_user


class EmailVerificationTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = make_user("verify_target", verified=False)

    def test_valid_token_verifies_the_account(self):
        token = make_email_verification_token(self.user)
        response = self.client.post("/api/v1/auth/email/verify/", {"token": token}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.email_verified_at)

    def test_invalid_token_is_rejected(self):
        response = self.client.post("/api/v1/auth/email/verify/", {"token": "garbage"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.user.refresh_from_db()
        self.assertIsNone(self.user.email_verified_at)

    @override_settings(AUTH_EMAIL_VERIFICATION_TOKEN_TIMEOUT=1)
    def test_expired_token_is_rejected(self):
        token = make_email_verification_token(self.user)
        import time

        time.sleep(2)
        response = self.client.post("/api/v1/auth/email/verify/", {"token": token}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_reusing_a_verification_token_is_a_harmless_no_op(self):
        token = make_email_verification_token(self.user)
        first = self.client.post("/api/v1/auth/email/verify/", {"token": token}, format="json")
        second = self.client.post("/api/v1/auth/email/verify/", {"token": token}, format="json")
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(second.status_code, status.HTTP_200_OK)

    def test_resend_sends_a_new_email_for_unverified_account(self):
        response = self.client.post("/api/v1/auth/email/resend/", {"email": self.user.email}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)

    def test_resend_is_silent_no_op_for_already_verified_account(self):
        verified = make_user("already_verified", verified=True)
        response = self.client.post("/api/v1/auth/email/resend/", {"email": verified.email}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 0)

    def test_resend_does_not_reveal_whether_account_exists(self):
        known = self.client.post("/api/v1/auth/email/resend/", {"email": self.user.email}, format="json")
        unknown = self.client.post(
            "/api/v1/auth/email/resend/", {"email": "nobody-at-all@example.com"}, format="json"
        )
        self.assertEqual(known.status_code, unknown.status_code)
        self.assertEqual(known.data["message"], unknown.data["message"])

    def test_resend_is_rate_limited(self):
        for _ in range(4):
            response = self.client.post("/api/v1/auth/email/resend/", {"email": self.user.email}, format="json")
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

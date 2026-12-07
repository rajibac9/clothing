from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase

User = get_user_model()

STRONG_PASSWORD = "Str0ng-Erp-Passw0rd!"


class RegistrationTests(APITestCase):
    def setUp(self):
        # DRF's throttle counters live in Django's cache, which (unlike
        # the DB) is NOT reset between tests by the test runner — without
        # this, an earlier test's requests count toward this test's rate
        # limit and cause flaky, order-dependent failures.
        cache.clear()

    def test_valid_registration_creates_account(self):
        response = self.client.post(
            "/api/v1/auth/register/",
            {"email": "New@Example.com", "password": STRONG_PASSWORD, "first_name": "John", "last_name": "Doe"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertTrue(response.data["success"])
        self.assertNotIn("data", response.data, "spec's registration example has no data key")

        user = User.objects.get(email="new@example.com")
        self.assertEqual(user.first_name, "John")

    def test_email_is_normalized_to_lowercase(self):
        self.client.post(
            "/api/v1/auth/register/", {"email": "MixedCase@Example.COM", "password": STRONG_PASSWORD}, format="json"
        )
        self.assertTrue(User.objects.filter(email="mixedcase@example.com").exists())

    def test_invalid_email_is_rejected(self):
        response = self.client.post(
            "/api/v1/auth/register/", {"email": "not-an-email", "password": STRONG_PASSWORD}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", response.data["errors"])

    def test_duplicate_email_is_rejected(self):
        User.objects.create_user(email="dup@example.com", password=STRONG_PASSWORD)
        response = self.client.post(
            "/api/v1/auth/register/", {"email": "dup@example.com", "password": STRONG_PASSWORD}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_duplicate_email_is_case_insensitive(self):
        User.objects.create_user(email="dup@example.com", password=STRONG_PASSWORD)
        response = self.client.post(
            "/api/v1/auth/register/", {"email": "DUP@EXAMPLE.COM", "password": STRONG_PASSWORD}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(User.objects.filter(email="dup@example.com").count(), 1)

    def test_weak_password_is_rejected(self):
        response = self.client.post(
            "/api/v1/auth/register/", {"email": "weak@example.com", "password": "1234"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password", response.data["errors"])
        self.assertFalse(User.objects.filter(email="weak@example.com").exists())

    def test_password_is_hashed_not_stored_plain(self):
        self.client.post(
            "/api/v1/auth/register/", {"email": "hash@example.com", "password": STRONG_PASSWORD}, format="json"
        )
        user = User.objects.get(email="hash@example.com")
        self.assertNotEqual(user.password, STRONG_PASSWORD)
        self.assertTrue(user.password.startswith("pbkdf2_") or user.password.startswith("md5$"))

    def test_password_is_never_returned_in_response(self):
        response = self.client.post(
            "/api/v1/auth/register/", {"email": "safe@example.com", "password": STRONG_PASSWORD}, format="json"
        )
        self.assertNotIn(STRONG_PASSWORD, str(response.data))
        self.assertNotIn("password", str(response.data).lower())

    def test_registration_sends_verification_email(self):
        self.client.post(
            "/api/v1/auth/register/", {"email": "verify-me@example.com", "password": STRONG_PASSWORD}, format="json"
        )
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("verify-me@example.com", mail.outbox[0].to)
        self.assertNotIn(STRONG_PASSWORD, mail.outbox[0].body)

    def test_new_account_is_unverified_by_default(self):
        self.client.post(
            "/api/v1/auth/register/", {"email": "unverified@example.com", "password": STRONG_PASSWORD}, format="json"
        )
        user = User.objects.get(email="unverified@example.com")
        self.assertIsNone(user.email_verified_at)

    def test_registration_throttled(self):
        for i in range(6):
            response = self.client.post(
                "/api/v1/auth/register/",
                {"email": f"throttle{i}@example.com", "password": STRONG_PASSWORD},
                format="json",
            )
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

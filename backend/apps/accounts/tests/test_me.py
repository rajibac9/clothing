from rest_framework import status
from rest_framework.test import APITestCase

from .factories import make_user


class MeTests(APITestCase):
    def setUp(self):
        self.user = make_user("me_user", first_name="Jane", last_name="Doe")

    def test_authenticated_user_can_access_me(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get("/api/v1/auth/me/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data["data"]
        self.assertEqual(data["email"], self.user.email)
        self.assertEqual(data["first_name"], "Jane")
        self.assertTrue(data["email_verified"])

    def test_unauthenticated_user_cannot_access_me(self):
        response = self.client.get("/api/v1/auth/me/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_me_never_exposes_password_or_internal_fields(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get("/api/v1/auth/me/")
        data = response.data["data"]
        for forbidden in ("password", "is_staff", "is_superuser", "is_active", "status"):
            self.assertNotIn(forbidden, data)

    def test_me_exposes_public_id_not_internal_pk(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get("/api/v1/auth/me/")
        self.assertEqual(response.data["data"]["id"], str(self.user.public_id))
        self.assertNotEqual(response.data["data"]["id"], str(self.user.pk))

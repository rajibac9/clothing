"""
Tests for GET /api/v1/health/.

Covers the Phase 01 requirement exactly: the endpoint exists, responds
200, responds JSON, and reports the expected status value — without
requiring authentication.
"""

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase


class HealthCheckTests(APITestCase):
    def test_health_endpoint_resolves_by_name(self):
        url = reverse("health-check")
        self.assertEqual(url, "/api/v1/health/")

    def test_health_endpoint_returns_200(self):
        url = reverse("health-check")
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_health_endpoint_returns_json(self):
        url = reverse("health-check")
        response = self.client.get(url)
        self.assertEqual(response["Content-Type"], "application/json")

    def test_health_endpoint_returns_expected_status_value(self):
        url = reverse("health-check")
        response = self.client.get(url)
        self.assertEqual(response.data, {"status": "ok"})

    def test_health_endpoint_does_not_require_authentication(self):
        # No credentials set on self.client at all — an anonymous request
        # must still succeed.
        url = reverse("health-check")
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

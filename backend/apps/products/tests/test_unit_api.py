"""Phase 06 spec section 71 — UNIT TESTS (34-37)."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.products.models import Unit
from common.exceptions.exceptions import ApplicationError

from .factories import make_tenant_with_owner, make_unit


class UnitAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_34_create_unit(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/units/", {"name": "Roll", "code": "ROLL"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_35_unit_code_uniqueness(self):
        make_unit(self.tenant, code="ROLL")
        with self.assertRaises(ApplicationError):
            make_unit(self.tenant, code="roll", name="Another Roll")

    def test_35b_cannot_shadow_a_system_unit_code(self):
        with self.assertRaises(ApplicationError):
            make_unit(self.tenant, code="pcs", name="My Own Piece")

    def test_36_decimal_precision_validation(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/units/",
            {"name": "Bad", "code": "BAD", "decimal_precision": 10},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_37_tenant_isolation(self):
        other_tenant, _ = make_tenant_with_owner()
        foreign_unit = make_unit(other_tenant, code="FOREIGNU")
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/units/{foreign_unit.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_system_units_visible_to_every_tenant(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/units/", **self._headers())
        codes = {u["code"] for u in response.data["results"]}
        self.assertIn("PCS", codes)
        self.assertIn("KG", codes)

    def test_system_unit_cannot_be_modified(self):
        system_unit = Unit.objects.get(code="PCS", tenant=None)
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/units/{system_unit.public_id}/", {"name": "Hacked"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

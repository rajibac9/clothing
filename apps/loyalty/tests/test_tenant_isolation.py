"""Phase 20 spec section 58 — tenant isolation, including the spec's own
malicious cross-tenant payload pattern."""

from rest_framework import status
from rest_framework.test import APITestCase

from common.exceptions.exceptions import ApplicationError

from apps.loyalty.services import enroll_customer

from .factories import make_customer, make_loyalty_account, make_loyalty_program, make_tenant_with_business


class LoyaltyTenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.other_tenant, self.other_owner, self.other_business = make_tenant_with_business()
        self.program = make_loyalty_program(self.tenant, self.business, code="ISO1")
        self.customer = make_customer(self.tenant)
        self.account = make_loyalty_account(self.tenant, self.business, self.customer, self.program)

    def _headers(self, tenant):
        return {"HTTP_X_TENANT_ID": str(tenant.public_id)}

    def test_tenant_a_cannot_view_tenant_b_program(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/loyalty/programs/{self.program.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_view_tenant_b_account(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get(f"/api/v1/loyalty/accounts/{self.account.public_id}/", **self._headers(self.other_tenant))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_adjust_tenant_b_account(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.post(
            f"/api/v1/loyalty/accounts/{self.account.public_id}/adjust/", {"points": 100, "reason": "x"}, format="json", **self._headers(self.other_tenant)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cross_tenant_customer_program_combination_rejected(self):
        other_customer = make_customer(self.other_tenant)
        with self.assertRaises(ApplicationError):
            enroll_customer(tenant=self.tenant, business=self.business, customer=other_customer, program=self.program)

    def test_cross_tenant_program_business_combination_rejected(self):
        with self.assertRaises(ApplicationError):
            enroll_customer(tenant=self.other_tenant, business=self.other_business, customer=self.customer, program=self.program)

    def test_malicious_business_id_in_create_payload_ignored(self):
        """spec section 58's own explicit malicious-payload pattern —
        the actual business is ALWAYS resolved server-side from the
        tenant header, never trusted from the request body."""
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/loyalty/programs/",
            {"name": "Malicious", "code": "MAL1", "currency": "NPR", "business_id": self.other_business.pk, "tenant_id": str(self.other_tenant.public_id)},
            format="json", **self._headers(self.tenant),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        from apps.loyalty.models import LoyaltyProgram

        created = LoyaltyProgram.objects.get(public_id=response.data["data"]["id"])
        self.assertEqual(created.business_id, self.business.id)

    def test_tenant_a_program_not_in_tenant_b_list(self):
        self.client.force_authenticate(user=self.other_owner)
        response = self.client.get("/api/v1/loyalty/programs/", **self._headers(self.other_tenant))
        ids = [row["id"] for row in response.data["results"]]
        self.assertNotIn(str(self.program.public_id), ids)

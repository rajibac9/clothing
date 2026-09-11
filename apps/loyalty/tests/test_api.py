from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from .factories import make_customer, make_loyalty_account, make_loyalty_program, make_tenant_with_business


class LoyaltyAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.client.force_authenticate(user=self.owner)

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_create_program_via_api(self):
        response = self.client.post(
            "/api/v1/loyalty/programs/",
            {"name": "API Rewards", "code": "APIREWARDS", "currency": "NPR"},
            format="json", **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["code"], "APIREWARDS")

    def test_activate_deactivate_program_via_api(self):
        program_id = self.client.post(
            "/api/v1/loyalty/programs/", {"name": "P", "code": "P1", "currency": "NPR"}, format="json", **self._headers()
        ).data["data"]["id"]
        deactivate = self.client.post(f"/api/v1/loyalty/programs/{program_id}/deactivate/", format="json", **self._headers())
        self.assertFalse(deactivate.data["data"]["is_active"])
        activate = self.client.post(f"/api/v1/loyalty/programs/{program_id}/activate/", format="json", **self._headers())
        self.assertTrue(activate.data["data"]["is_active"])

    def test_create_tier_via_api(self):
        program_id = self.client.post(
            "/api/v1/loyalty/programs/", {"name": "P", "code": "P2", "currency": "NPR"}, format="json", **self._headers()
        ).data["data"]["id"]
        response = self.client.post(
            "/api/v1/loyalty/tiers/", {"program_id": program_id, "name": "Gold", "code": "GOLD"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_enroll_and_view_customer_loyalty_summary(self):
        program = make_loyalty_program(self.tenant, self.business, code="SUMMARY1")
        customer = make_customer(self.tenant)

        enroll = self.client.post(
            f"/api/v1/customers/{customer.public_id}/loyalty/enroll/", {"program_id": str(program.public_id)}, format="json", **self._headers()
        )
        self.assertEqual(enroll.status_code, status.HTTP_201_CREATED, enroll.data)

        summary = self.client.get(f"/api/v1/customers/{customer.public_id}/loyalty/", **self._headers())
        self.assertTrue(summary.data["data"]["enrolled"])
        self.assertEqual(summary.data["data"]["points_balance"], 0)

    def test_summary_not_enrolled(self):
        make_loyalty_program(self.tenant, self.business, code="SUMMARY2")
        customer = make_customer(self.tenant)
        summary = self.client.get(f"/api/v1/customers/{customer.public_id}/loyalty/", **self._headers())
        self.assertFalse(summary.data["data"]["enrolled"])

    def test_account_patch_is_a_documented_no_op(self):
        program = make_loyalty_program(self.tenant, self.business, code="NOOP1")
        customer = make_customer(self.tenant)
        account = make_loyalty_account(self.tenant, self.business, customer, program)
        response = self.client.patch(
            f"/api/v1/loyalty/accounts/{account.public_id}/", {"points_balance": 999999}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        account.refresh_from_db()
        self.assertEqual(account.points_balance, 0)  # malicious PATCH silently ignored, never applied

    def test_adjust_via_api(self):
        program = make_loyalty_program(self.tenant, self.business, code="ADJ1")
        customer = make_customer(self.tenant)
        account = make_loyalty_account(self.tenant, self.business, customer, program)
        response = self.client.post(
            f"/api/v1/loyalty/accounts/{account.public_id}/adjust/", {"points": 100, "reason": "test bonus"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        account.refresh_from_db()
        self.assertEqual(account.points_balance, 100)

    def test_redeem_via_api_never_trusts_client_value(self):
        program = make_loyalty_program(self.tenant, self.business, code="RED1", redemption_value_per_point=Decimal("0.01"))
        customer = make_customer(self.tenant)
        account = make_loyalty_account(self.tenant, self.business, customer, program)
        self.client.post(f"/api/v1/loyalty/accounts/{account.public_id}/adjust/", {"points": 500, "reason": "seed"}, format="json", **self._headers())

        response = self.client.post(
            f"/api/v1/loyalty/accounts/{account.public_id}/redeem/", {"points": 200}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["redemption_value"], "2.0000")

    def test_validate_redemption_via_api(self):
        program = make_loyalty_program(self.tenant, self.business, code="VAL1")
        customer = make_customer(self.tenant)
        account = make_loyalty_account(self.tenant, self.business, customer, program)
        response = self.client.post(
            "/api/v1/loyalty/validate-redemption/", {"account_id": str(account.public_id), "points": 10}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)  # insufficient points (balance is 0)

    def test_transactions_list_via_api(self):
        program = make_loyalty_program(self.tenant, self.business, code="TXN1")
        customer = make_customer(self.tenant)
        account = make_loyalty_account(self.tenant, self.business, customer, program)
        self.client.post(f"/api/v1/loyalty/accounts/{account.public_id}/adjust/", {"points": 50, "reason": "seed"}, format="json", **self._headers())
        response = self.client.get(f"/api/v1/loyalty/accounts/{account.public_id}/transactions/", **self._headers())
        self.assertEqual(response.data["count"], 1)

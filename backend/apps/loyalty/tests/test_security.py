"""Phase 20 spec sections 56-57, 73 — RBAC, including "cashiers should
not automatically have loyalty.adjust/loyalty.override"."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.engine import has_permission
from apps.roles.tests.factories import add_member, make_user

from .factories import make_customer, make_loyalty_account, make_loyalty_program, make_tenant_with_business


class LoyaltyRBACTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.program = make_loyalty_program(self.tenant, self.business, code="RBAC1")
        self.customer = make_customer(self.tenant)
        self.account = make_loyalty_account(self.tenant, self.business, self.customer, self.program)

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_cashier_cannot_adjust_points(self):
        cashier = make_user("cashier_loy1")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.post(
            f"/api/v1/loyalty/accounts/{self.account.public_id}/adjust/", {"points": 100, "reason": "x"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_can_redeem_points(self):
        from apps.loyalty.services import adjust_points

        adjust_points(account=self.account, points=500, reason="seed", actor=self.owner)
        cashier = make_user("cashier_loy2")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.post(
            f"/api/v1/loyalty/accounts/{self.account.public_id}/redeem/", {"points": 100}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_cashier_cannot_create_program(self):
        cashier = make_user("cashier_loy3")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.post(
            "/api/v1/loyalty/programs/", {"name": "X", "code": "X1", "currency": "NPR"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cashier_has_no_override_permission(self):
        cashier = make_user("cashier_loy4")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.assertFalse(has_permission(cashier, self.tenant, "loyalty.account.override"))
        self.assertFalse(has_permission(cashier, self.tenant, "loyalty.account.adjust"))

    def test_store_owner_has_adjust_and_override(self):
        self.assertTrue(has_permission(self.owner, self.tenant, "loyalty.account.adjust"))
        self.assertTrue(has_permission(self.owner, self.tenant, "loyalty.account.override"))

    def test_store_manager_can_administer_but_not_adjust(self):
        manager = make_user("manager_loy1")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        self.assertTrue(has_permission(manager, self.tenant, "loyalty.program.create"))
        self.assertTrue(has_permission(manager, self.tenant, "loyalty.account.redeem"))
        self.assertFalse(has_permission(manager, self.tenant, "loyalty.account.adjust"))
        self.assertFalse(has_permission(manager, self.tenant, "loyalty.account.override"))

    def test_accountant_has_financial_visibility_only(self):
        accountant = make_user("accountant_loy1")
        add_member(self.tenant, accountant, role_codes=["ACCOUNTANT"])
        self.assertTrue(has_permission(accountant, self.tenant, "loyalty.transaction.view"))
        self.assertFalse(has_permission(accountant, self.tenant, "loyalty.account.adjust"))
        self.assertFalse(has_permission(accountant, self.tenant, "loyalty.program.create"))

    def test_unauthenticated_request_rejected(self):
        response = self.client.get("/api/v1/loyalty/programs/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

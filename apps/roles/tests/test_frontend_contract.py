"""
Phase 04 spec section 49: GET /api/v1/tenants/current/ (Phase 02/03) is
extended here to also report roles + effective permissions, so a future
frontend never has to compute authorization client-side.
"""

from rest_framework.test import APITestCase

from .factories import add_member, make_superuser, make_tenant, make_user


class TenantCurrentFrontendContractTests(APITestCase):
    def setUp(self):
        self.owner = make_user("contract_owner")
        self.tenant = make_tenant(owner=self.owner)
        add_member(self.tenant, self.owner, role_codes=["STORE_OWNER"])

    def test_current_tenant_reports_roles_and_permissions(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(
            "/api/v1/tenants/current/", HTTP_X_TENANT_ID=str(self.tenant.public_id)
        )
        data = response.data["data"]
        self.assertIn("STORE_OWNER", data["roles"])
        self.assertIn("products.product.create", data["permissions"])
        self.assertNotIn("platform.tenant.manage", data["permissions"])

    def test_cashier_sees_only_their_own_narrow_permissions(self):
        cashier = make_user("contract_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])

        self.client.force_authenticate(user=cashier)
        response = self.client.get(
            "/api/v1/tenants/current/", HTTP_X_TENANT_ID=str(self.tenant.public_id)
        )
        data = response.data["data"]
        self.assertEqual(data["roles"], ["CASHIER"])
        self.assertIn("pos.sale.create", data["permissions"])
        self.assertNotIn("products.product.delete", data["permissions"])

    def test_superadmin_context_reports_super_admin_role_and_full_permissions(self):
        admin = make_superuser()
        self.client.force_authenticate(user=admin)
        response = self.client.get(
            "/api/v1/tenants/current/", HTTP_X_TENANT_ID=str(self.tenant.public_id)
        )
        data = response.data["data"]
        self.assertEqual(data["roles"], ["SUPER_ADMIN"])
        self.assertIn("platform.tenant.manage", data["permissions"])

    def test_membership_roster_reports_rbac_roles(self):
        cashier = make_user("contract_roster_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/tenants/{self.tenant.public_id}/members/")
        by_email = {m["user"]["email"]: m["rbac_roles"] for m in response.data["results"]}
        self.assertEqual(by_email[cashier.email], ["CASHIER"])

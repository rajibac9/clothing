"""
Cross-tenant security tests — the mandatory scenario from the Phase 02
spec (sections 30, 31, 32, 54).

    Tenant A: "ABC Fashion"      User A belongs to Tenant A
    Tenant B: "XYZ Electronics"  User B belongs to Tenant B

    User A -> ABC Fashion      = ALLOWED
    User A -> XYZ Electronics  = DENIED
    User B -> XYZ Electronics  = ALLOWED
    User B -> ABC Fashion      = DENIED
    No membership              = DENIED (both)
    Suspended membership       = DENIED
    Removed membership         = DENIED

Every angle these tests check maps directly to the phase spec's security
checklist (section 53): tenant listing isolation, tenant detail
isolation, membership isolation, IDOR via URL substitution, IDOR via the
X-Tenant-ID header, and status-gated membership.
"""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.tenants.models import MembershipStatus
from apps.tenants.services import TenantService

from .factories import make_user


class CrossTenantAccessTests(APITestCase):
    def setUp(self):
        self.user_a = make_user("user_a")
        self.user_b = make_user("user_b")
        self.outsider = make_user("outsider")  # belongs to neither tenant

        self.tenant_a = TenantService.create_tenant(name="ABC Fashion", owner=self.user_a)
        self.tenant_b = TenantService.create_tenant(name="XYZ Electronics", owner=self.user_b)

    # -- Tenant detail: the exact matrix from section 54 -----------------

    def test_user_a_can_access_tenant_a(self):
        self.client.force_authenticate(user=self.user_a)
        response = self.client.get(f"/api/v1/tenants/{self.tenant_a.public_id}/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["name"], "ABC Fashion")

    def test_user_a_cannot_access_tenant_b(self):
        self.client.force_authenticate(user=self.user_a)
        response = self.client.get(f"/api/v1/tenants/{self.tenant_b.public_id}/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_user_b_can_access_tenant_b(self):
        self.client.force_authenticate(user=self.user_b)
        response = self.client.get(f"/api/v1/tenants/{self.tenant_b.public_id}/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["name"], "XYZ Electronics")

    def test_user_b_cannot_access_tenant_a(self):
        self.client.force_authenticate(user=self.user_b)
        response = self.client.get(f"/api/v1/tenants/{self.tenant_a.public_id}/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_user_with_no_membership_cannot_access_either_tenant(self):
        self.client.force_authenticate(user=self.outsider)
        for tenant in (self.tenant_a, self.tenant_b):
            response = self.client.get(f"/api/v1/tenants/{tenant.public_id}/")
            self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_suspended_member_cannot_access_tenant(self):
        membership = self.tenant_a.memberships.get(user=self.user_a)
        membership.status = MembershipStatus.SUSPENDED
        membership.save(update_fields=["status"])

        self.client.force_authenticate(user=self.user_a)
        response = self.client.get(f"/api/v1/tenants/{self.tenant_a.public_id}/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_removed_member_cannot_access_tenant(self):
        membership = self.tenant_a.memberships.get(user=self.user_a)
        membership.status = MembershipStatus.REMOVED
        membership.save(update_fields=["status"])

        self.client.force_authenticate(user=self.user_a)
        response = self.client.get(f"/api/v1/tenants/{self.tenant_a.public_id}/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    # -- Tenant listing isolation -----------------------------------------

    def test_listing_shows_only_own_tenants_not_others(self):
        self.client.force_authenticate(user=self.user_a)
        response = self.client.get("/api/v1/tenants/")
        names = {t["name"] for t in response.data["results"]}
        self.assertIn("ABC Fashion", names)
        self.assertNotIn("XYZ Electronics", names)

    def test_listing_is_empty_for_user_with_no_membership(self):
        self.client.force_authenticate(user=self.outsider)
        response = self.client.get("/api/v1/tenants/")
        self.assertEqual(response.data["results"], [])

    # -- IDOR: swapping a legitimate ID for another tenant's real ID -----

    def test_idor_via_url_substitution_is_blocked(self):
        """User A is legitimately authorized for Tenant A; simply editing
        the URL to Tenant B's real (non-guessable) UUID must still fail."""
        self.client.force_authenticate(user=self.user_a)
        # Sanity check: A's own tenant works.
        own = self.client.get(f"/api/v1/tenants/{self.tenant_a.public_id}/")
        self.assertEqual(own.status_code, status.HTTP_200_OK)
        # Swap in B's real ID.
        other = self.client.get(f"/api/v1/tenants/{self.tenant_b.public_id}/")
        self.assertEqual(other.status_code, status.HTTP_404_NOT_FOUND)

    def test_idor_via_update_url_substitution_is_blocked(self):
        self.client.force_authenticate(user=self.user_a)
        response = self.client.patch(
            f"/api/v1/tenants/{self.tenant_b.public_id}/", {"phone": "999"}, format="json"
        )
        self.assertIn(response.status_code, (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND))
        self.tenant_b.refresh_from_db()
        self.assertNotEqual(self.tenant_b.phone, "999")

    # -- Tenant context (X-Tenant-ID header) isolation --------------------

    def test_tenant_context_header_honors_membership(self):
        self.client.force_authenticate(user=self.user_a)
        response = self.client.get(
            "/api/v1/tenants/current/", HTTP_X_TENANT_ID=str(self.tenant_a.public_id)
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["tenant"]["name"], "ABC Fashion")

    def test_tenant_context_header_rejects_foreign_tenant(self):
        """The classic IDOR attempt: an authenticated user simply names
        another tenant's real ID in the selection header."""
        self.client.force_authenticate(user=self.user_a)
        response = self.client.get(
            "/api/v1/tenants/current/", HTTP_X_TENANT_ID=str(self.tenant_b.public_id)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_context_ignores_request_body_tenant_id(self):
        """A client-supplied tenant_id in the body/query string must never
        be trusted as authorization — only the verified header + membership
        matter, and this endpoint doesn't even look at the body."""
        self.client.force_authenticate(user=self.user_a)
        response = self.client.get(
            f"/api/v1/tenants/current/?tenant_id={self.tenant_b.public_id}",
            HTTP_X_TENANT_ID=str(self.tenant_a.public_id),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["tenant"]["name"], "ABC Fashion")

    # -- Membership roster isolation ---------------------------------------

    def test_membership_list_visible_to_own_tenant_member(self):
        self.client.force_authenticate(user=self.user_a)
        response = self.client.get(f"/api/v1/tenants/{self.tenant_a.public_id}/members/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        emails = {m["user"]["email"] for m in response.data["results"]}
        self.assertIn(self.user_a.email, emails)

    def test_membership_list_blocked_for_non_member(self):
        self.client.force_authenticate(user=self.user_a)
        response = self.client.get(f"/api/v1/tenants/{self.tenant_b.public_id}/members/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_membership_list_never_leaks_across_tenants(self):
        self.client.force_authenticate(user=self.user_b)
        response = self.client.get(f"/api/v1/tenants/{self.tenant_b.public_id}/members/")
        emails = {m["user"]["email"] for m in response.data["results"]}
        self.assertIn(self.user_b.email, emails)
        self.assertNotIn(self.user_a.email, emails)

"""Unit tests for resolve_tenant_context — the function every tenant
access-control decision in this app ultimately runs through."""

import uuid

from django.contrib.auth.models import AnonymousUser
from django.test import RequestFactory, TestCase
from rest_framework.exceptions import NotFound, PermissionDenied

from apps.tenants.context import TENANT_HEADER, resolve_tenant_context
from apps.tenants.models import MembershipStatus, TenantStatus
from apps.tenants.services import TenantService

from .factories import make_superuser, make_user


class ResolveTenantContextTests(TestCase):
    def setUp(self):
        self.rf = RequestFactory()
        self.owner = make_user()
        self.tenant = TenantService.create_tenant(name="ABC Fashion", owner=self.owner)

    def _request(self, user, tenant_public_id=None):
        request = self.rf.get("/api/v1/tenants/current/")
        request.user = user
        if tenant_public_id is not None:
            request.META[TENANT_HEADER] = str(tenant_public_id)
        return request

    def test_no_header_returns_none_none(self):
        request = self._request(self.owner)
        self.assertEqual(resolve_tenant_context(request), (None, None))

    def test_valid_header_for_active_member_resolves(self):
        request = self._request(self.owner, self.tenant.public_id)
        tenant, membership = resolve_tenant_context(request)
        self.assertEqual(tenant, self.tenant)
        self.assertEqual(membership.user, self.owner)

    def test_unauthenticated_user_is_rejected(self):
        request = self._request(AnonymousUser(), self.tenant.public_id)
        with self.assertRaises(PermissionDenied):
            resolve_tenant_context(request)

    def test_unknown_tenant_id_returns_not_found(self):
        request = self._request(self.owner, uuid.uuid4())
        with self.assertRaises(NotFound):
            resolve_tenant_context(request)

    def test_malformed_tenant_id_returns_not_found(self):
        request = self._request(self.owner, "not-a-uuid")
        with self.assertRaises(NotFound):
            resolve_tenant_context(request)

    def test_non_member_gets_not_found_not_permission_denied(self):
        stranger = make_user()
        request = self._request(stranger, self.tenant.public_id)
        # Deliberately NotFound, not PermissionDenied: a non-member must
        # not be able to distinguish "wrong ID" from "right ID, not yours".
        with self.assertRaises(NotFound):
            resolve_tenant_context(request)

    def test_suspended_membership_is_denied(self):
        membership = self.tenant.memberships.get(user=self.owner)
        membership.status = MembershipStatus.SUSPENDED
        membership.save(update_fields=["status"])

        request = self._request(self.owner, self.tenant.public_id)
        with self.assertRaises(NotFound):
            resolve_tenant_context(request)

    def test_removed_membership_is_denied(self):
        membership = self.tenant.memberships.get(user=self.owner)
        membership.status = MembershipStatus.REMOVED
        membership.save(update_fields=["status"])

        request = self._request(self.owner, self.tenant.public_id)
        with self.assertRaises(NotFound):
            resolve_tenant_context(request)

    def test_suspended_tenant_denies_its_own_active_member(self):
        self.tenant.status = TenantStatus.SUSPENDED
        self.tenant.save(update_fields=["status"])

        request = self._request(self.owner, self.tenant.public_id)
        with self.assertRaises(PermissionDenied):
            resolve_tenant_context(request)

    def test_superadmin_bypasses_membership_check(self):
        admin = make_superuser()
        request = self._request(admin, self.tenant.public_id)
        tenant, membership = resolve_tenant_context(request)
        self.assertEqual(tenant, self.tenant)
        self.assertIsNone(membership)

    def test_superadmin_bypasses_tenant_accessibility_check(self):
        self.tenant.status = TenantStatus.SUSPENDED
        self.tenant.save(update_fields=["status"])
        admin = make_superuser()
        request = self._request(admin, self.tenant.public_id)
        tenant, _ = resolve_tenant_context(request)
        self.assertEqual(tenant, self.tenant)

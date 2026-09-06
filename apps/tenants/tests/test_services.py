from unittest.mock import patch

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError
from apps.tenants.models import MembershipRole, Tenant
from apps.tenants.services import TenantService

from .factories import make_user


class CreateTenantTests(TestCase):
    def test_creates_tenant_and_owner_membership_together(self):
        owner = make_user()
        tenant = TenantService.create_tenant(name="ABC Fashion", owner=owner)

        self.assertTrue(Tenant.objects.filter(pk=tenant.pk).exists())
        membership = tenant.memberships.get(user=owner)
        self.assertEqual(membership.role, MembershipRole.OWNER)

    def test_rolls_back_tenant_creation_if_membership_grant_fails(self):
        owner = make_user()
        with patch.object(TenantService, "add_member", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                TenantService.create_tenant(name="Doomed Co", owner=owner)

        self.assertFalse(Tenant.objects.filter(name="Doomed Co").exists())


class AddMemberTests(TestCase):
    def test_adding_an_existing_member_again_is_rejected(self):
        owner = make_user()
        tenant = TenantService.create_tenant(name="ABC Fashion", owner=owner)

        with self.assertRaises(ApplicationError):
            TenantService.add_member(tenant=tenant, user=owner)

    def test_add_member_sets_joined_at_only_when_active(self):
        from apps.tenants.models import MembershipStatus

        owner = make_user()
        tenant = TenantService.create_tenant(name="ABC Fashion", owner=owner)
        invitee = make_user()

        membership = TenantService.add_member(
            tenant=tenant, user=invitee, status=MembershipStatus.INVITED
        )
        self.assertIsNone(membership.joined_at)

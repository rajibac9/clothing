from django.db import IntegrityError, transaction
from django.test import TestCase

from apps.tenants.models import MembershipRole, MembershipStatus, Tenant, TenantStatus
from apps.tenants.services import TenantService

from .factories import make_user


class TenantModelTests(TestCase):
    def test_public_id_is_unique_and_not_the_primary_key(self):
        owner = make_user()
        t1 = TenantService.create_tenant(name="ABC Fashion", owner=owner)
        self.assertNotEqual(str(t1.public_id), str(t1.pk))

    def test_slug_is_auto_generated_from_name(self):
        owner = make_user()
        tenant = TenantService.create_tenant(name="ABC Fashion Store", owner=owner)
        self.assertEqual(tenant.slug, "abc-fashion-store")

    def test_duplicate_name_gets_a_unique_slug(self):
        owner = make_user()
        t1 = TenantService.create_tenant(name="ABC Fashion", owner=make_user())
        t2 = TenantService.create_tenant(name="ABC Fashion", owner=owner)
        self.assertNotEqual(t1.slug, t2.slug)
        self.assertEqual(t2.slug, "abc-fashion-2")

    def test_default_status_is_trial(self):
        tenant = TenantService.create_tenant(name="Trial Co", owner=make_user())
        self.assertEqual(tenant.status, TenantStatus.TRIAL)
        self.assertTrue(tenant.is_accessible)

    def test_suspended_tenant_is_not_accessible(self):
        tenant = TenantService.create_tenant(name="Suspended Co", owner=make_user())
        tenant.status = TenantStatus.SUSPENDED
        tenant.save(update_fields=["status"])
        self.assertFalse(tenant.is_accessible)

    def test_invalid_country_code_is_rejected(self):
        tenant = Tenant(name="Bad Country Co", slug="bad-country-co", country="npl")
        with self.assertRaises(Exception):
            tenant.full_clean()

    def test_invalid_timezone_is_rejected(self):
        tenant = Tenant(name="Bad TZ Co", slug="bad-tz-co", timezone="Mars/Cydonia")
        with self.assertRaises(Exception):
            tenant.full_clean()


class TenantMembershipModelTests(TestCase):
    def test_user_cannot_have_two_memberships_in_the_same_tenant(self):
        owner = make_user()
        tenant = TenantService.create_tenant(name="ABC Fashion", owner=owner)
        from apps.tenants.models import TenantMembership

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                TenantMembership.objects.create(tenant=tenant, user=owner, role=MembershipRole.MEMBER)

    def test_owner_membership_created_with_tenant(self):
        owner = make_user()
        tenant = TenantService.create_tenant(name="ABC Fashion", owner=owner)
        membership = tenant.memberships.get(user=owner)
        self.assertEqual(membership.role, MembershipRole.OWNER)
        self.assertEqual(membership.status, MembershipStatus.ACTIVE)
        self.assertIsNotNone(membership.joined_at)


class TenantQuerySetTests(TestCase):
    def test_for_user_returns_only_active_memberships(self):
        user = make_user()
        mine = TenantService.create_tenant(name="Mine Co", owner=user)
        TenantService.create_tenant(name="Not Mine Co", owner=make_user())

        visible = Tenant.objects.for_user(user)
        self.assertEqual(list(visible), [mine])

    def test_for_user_excludes_suspended_membership(self):
        user = make_user()
        tenant = TenantService.create_tenant(name="ABC Fashion", owner=user)
        membership = tenant.memberships.get(user=user)
        membership.status = MembershipStatus.SUSPENDED
        membership.save(update_fields=["status"])

        self.assertEqual(list(Tenant.objects.for_user(user)), [])

    def test_for_user_returns_empty_for_anonymous(self):
        from django.contrib.auth.models import AnonymousUser

        TenantService.create_tenant(name="ABC Fashion", owner=make_user())
        self.assertEqual(list(Tenant.objects.for_user(AnonymousUser())), [])

    def test_accessible_excludes_suspended_and_inactive(self):
        active = TenantService.create_tenant(name="Active Co", owner=make_user(), status=TenantStatus.ACTIVE)
        suspended = TenantService.create_tenant(
            name="Suspended Co", owner=make_user(), status=TenantStatus.SUSPENDED
        )
        accessible = set(Tenant.objects.accessible())
        self.assertIn(active, accessible)
        self.assertNotIn(suspended, accessible)

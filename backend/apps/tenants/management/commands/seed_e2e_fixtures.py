"""
Dev/test-only tooling for the frontend's own Playwright E2E suite
(frontend/e2e/) -- NOT a business feature and not part of any numbered
phase's own scope. apps.tenants.views.TenantViewSet.create requires
IsSuperAdmin (Phase 02 spec section 26's own "self-service business
signup is out of scope"), so there is no API path an E2E test could use
to create its own tenant; this idempotently seeds exactly one deterministic
tenant + owner user via the ORM directly, the same way `manage.py
createsuperuser` or any other one-off dev command would, so the E2E
suite has a real account to log in with.

Idempotent (get_or_create throughout) -- safe to re-run before every
E2E run. Never touches any other tenant's data.
"""

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.accounts.models import User, UserStatus
from apps.businesses.models import BusinessProfile
from apps.businesses.services import BusinessProfileService
from apps.roles.models import Role, TenantMembershipRole
from apps.tenants.models import Tenant
from apps.tenants.services import TenantService

E2E_EMAIL = "e2e-owner@erpfornepal.test"
E2E_PASSWORD = "E2eTest!Passw0rd"
E2E_TENANT_NAME = "E2E Test Retailer"


class Command(BaseCommand):
    help = "Idempotently seed the one deterministic tenant + owner user the frontend's Playwright E2E suite logs in as."

    def handle(self, *args, **options):
        user, created_user = User.objects.get_or_create(
            email=E2E_EMAIL,
            defaults={
                "first_name": "E2E",
                "last_name": "Owner",
                "status": UserStatus.ACTIVE,
                "email_verified_at": timezone.now(),
            },
        )
        if created_user:
            user.set_password(E2E_PASSWORD)
            user.save(update_fields=["password"])
        elif not user.is_email_verified or user.status != UserStatus.ACTIVE:
            user.status = UserStatus.ACTIVE
            user.email_verified_at = timezone.now()
            user.save(update_fields=["status", "email_verified_at"])

        tenant = Tenant.objects.filter(name=E2E_TENANT_NAME).first()
        if tenant is None:
            tenant = TenantService.create_tenant(name=E2E_TENANT_NAME, owner=user, currency="NPR", country="NP", timezone="Asia/Kathmandu")
            self.stdout.write(self.style.SUCCESS(f"Created tenant {tenant.slug}"))
        else:
            self.stdout.write("Tenant already exists, reusing it.")

        # BusinessProfileService.create_profile() itself raises if one
        # already exists (Phase 05's own "one business profile per
        # tenant" invariant) rather than being idempotent -- guarded here.
        if not BusinessProfile.objects.filter(tenant=tenant).exists():
            BusinessProfileService.create_profile(tenant=tenant)

        membership = tenant.memberships.get(user=user)
        store_owner_role = Role.objects.get(code="STORE_OWNER", is_system=True)
        TenantMembershipRole.objects.get_or_create(membership=membership, role=store_owner_role)

        self.stdout.write(self.style.SUCCESS(f"E2E fixtures ready -- login with {E2E_EMAIL} / {E2E_PASSWORD} (tenant: {tenant.name}, id: {tenant.public_id})"))

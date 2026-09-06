"""Reuses apps.roles.tests.factories for tenant/user/membership/role
setup (already the established helper set) and adds business-profile
creation on top."""

from apps.businesses.services import BusinessProfileService
from apps.roles.tests.factories import add_member, make_superuser, make_tenant, make_user  # noqa: F401


def make_business(tenant=None, owner=None, **fields):
    tenant = tenant or make_tenant(owner=owner)
    return BusinessProfileService.create_profile(tenant=tenant, **fields)


def make_tenant_with_owner_and_business():
    """Common setup: a tenant, its Store Owner (with the RBAC role, not
    just Phase 02's plain 'owner' field), and a business profile."""
    owner = make_user()
    tenant = make_tenant(owner=owner)
    add_member(tenant, owner, role_codes=["STORE_OWNER"])
    business = make_business(tenant=tenant)
    return tenant, owner, business

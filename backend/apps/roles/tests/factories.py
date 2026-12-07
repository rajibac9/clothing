from django.contrib.auth import get_user_model

from apps.roles.models import Role, TenantMembershipRole
from apps.tenants.models import MembershipRole, MembershipStatus, TenantMembership
from apps.tenants.services import TenantService

User = get_user_model()
_counter = 0


def _next_n():
    global _counter
    _counter += 1
    return _counter


def make_user(label=None, **kwargs):
    label = label or f"rbacuser{_next_n()}"
    email = kwargs.pop("email", f"{label}@example.com")
    kwargs.setdefault("password", "pass1234!")
    from django.utils import timezone

    user = User.objects.create_user(email=email, **kwargs)
    user.email_verified_at = timezone.now()
    user.save(update_fields=["email_verified_at"])
    return user


def make_superuser(label=None, **kwargs):
    label = label or f"rbacadmin{_next_n()}"
    email = kwargs.pop("email", f"{label}@example.com")
    kwargs.setdefault("password", "pass1234!")
    return User.objects.create_superuser(email=email, **kwargs)


def make_tenant(name=None, owner=None):
    name = name or f"Tenant {_next_n()}"
    owner = owner or make_user()
    return TenantService.create_tenant(name=name, owner=owner)


def add_member(tenant, user, role_codes=(), membership_role=MembershipRole.MEMBER):
    """Creates (or reuses) a TenantMembership for `user` in `tenant` and
    grants each role code in `role_codes` (system role codes, or
    'tenant:<code>' — not needed here since tests create custom roles
    directly and pass Role instances via assign_role_obj below)."""
    membership, _created = TenantMembership.objects.get_or_create(
        tenant=tenant,
        user=user,
        defaults={"role": membership_role, "status": MembershipStatus.ACTIVE},
    )
    for code in role_codes:
        role = Role.objects.get(code=code, tenant__isnull=True)
        TenantMembershipRole.objects.get_or_create(membership=membership, role=role)
    return membership


def assign_role_obj(membership, role):
    TenantMembershipRole.objects.get_or_create(membership=membership, role=role)

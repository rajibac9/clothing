"""
The RBAC decision engine: "what is this user allowed to do inside this
tenant?" — the one place that question is ever actually answered.
Permission classes, views, and services all call into this rather than
re-deriving the answer themselves.

Security chain enforced here (Phase 04 spec section 1, 24, 62):

    authenticated user -> ACTIVE tenant membership -> ACTIVE roles on
    that membership -> permissions those roles carry

There is deliberately no "highest role wins globally" shortcut and no
caching yet (see module docstring note on caching below) — every call
re-derives the answer from the current database state for the specific
(user, tenant) pair given, never from some other tenant's membership.
"""

from django.contrib.auth import get_user_model

from apps.tenants.models import MembershipStatus, TenantMembership

from .models import Permission

User = get_user_model()


def _all_permission_codes():
    """Every permission code that exists — what a platform Super Admin
    effectively has, and the full catalog a role-builder UI would show."""
    return set(Permission.objects.values_list("code", flat=True))


def get_effective_permissions(user, tenant):
    """
    Returns the set of permission codes `user` effectively holds while
    operating in `tenant`.

    Empty set for: no user, unauthenticated user, no tenant, no ACTIVE
    membership in that tenant, or a tenant whose own lifecycle status
    doesn't permit operation (Tenant.is_accessible) — mirrors
    apps.tenants.context.resolve_tenant_context's philosophy of a single
    honest answer rather than raising from deep inside a query helper.

    Platform Super Admins (`user.is_superuser`) get every known
    permission, unconditionally — the same bypass Phase 02/03 already
    grant them for tenant visibility and tenant-context resolution.
    """
    if user is None or not getattr(user, "is_authenticated", False) or tenant is None:
        return set()

    if user.is_superuser:
        return _all_permission_codes()

    try:
        membership = tenant.memberships.get(user=user, status=MembershipStatus.ACTIVE)
    except TenantMembership.DoesNotExist:
        return set()

    if not tenant.is_accessible:
        return set()

    codes = Permission.objects.filter(
        roles__memberships=membership,
        roles__is_active=True,
    ).values_list("code", flat=True)
    return set(codes)


def has_permission(user, tenant, code):
    """True if `user` effectively holds permission `code` inside `tenant`."""
    if user is not None and getattr(user, "is_superuser", False):
        return True
    return code in get_effective_permissions(user, tenant)


def users_with_permission(tenant, code):
    """
    The reverse of `has_permission`: every user holding an ACTIVE
    membership in `tenant` through an active role granting `code`.

    Added in Phase 22 (Notifications & Alerts) so that app never has to
    re-derive "who is allowed to see this" itself — it just asks this
    function, exactly the way every other app already asks
    `has_permission`. Purely additive, like every other phase's own
    extension of `seed_rbac.py`'s catalog; this function changes no
    existing behavior and no existing caller.

    Deliberately excludes platform Super Admins: `has_permission`'s
    superuser bypass is about WHETHER an action is allowed, not about
    WHO should be notified about routine business events — including
    every superuser in every tenant's notification fan-out would be
    both wrong (they're not members of the business) and noisy.
    """
    if tenant is None:
        return User.objects.none()
    return User.objects.filter(
        tenant_memberships__tenant=tenant,
        tenant_memberships__status=MembershipStatus.ACTIVE,
        tenant_memberships__membership_roles__role__is_active=True,
        tenant_memberships__membership_roles__role__permissions__code=code,
    ).distinct()


# ---------------------------------------------------------------------------
# Caching (Phase 04 spec section 55): NOT implemented — deliberately.
#
# get_effective_permissions() above is structured as a single, pure
# function of (user, tenant) with no hidden state, specifically so a
# future phase can wrap it in a cache (e.g. Redis, keyed on
# f"perms:{user.pk}:{tenant.pk}", invalidated whenever a
# TenantMembershipRole or RolePermission row changes) without touching
# any caller. Every caller in this codebase goes through this function
# or has_permission() rather than querying roles/permissions directly,
# so that wrapping point genuinely covers every code path.
# ---------------------------------------------------------------------------

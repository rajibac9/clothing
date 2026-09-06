"""
Generic, reusable DRF permission classes — not specific to tenancy or any
one business domain. Tenant-specific permissions (HasTenantContext,
IsTenantOwnerOrSuperAdmin) live in apps/tenants/permissions.py instead.
"""

from rest_framework.permissions import BasePermission


class IsSuperAdmin(BasePermission):
    """
    Platform administrator — manages ERPFORNEPAL itself (tenants, tenant
    status, platform configuration, system monitoring), not any single
    business.

    Distinct from a tenant's own Owner role
    (apps.tenants.models.MembershipRole.OWNER), who manages one or more
    businesses but has no platform-wide authority. Implemented in terms
    of Django's built-in is_superuser flag for now — no dedicated
    SuperAdmin model exists yet, and none is needed until platform-staff
    accounts need something Django's own superuser flag can't express.
    """

    message = "This action is restricted to platform administrators."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_superuser)

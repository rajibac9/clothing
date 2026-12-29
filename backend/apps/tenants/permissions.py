"""
DRF permission classes for tenant-scoped access control.

`IsSuperAdmin` (a generic, domain-agnostic check) lives in
common.permissions.permissions — imported here for convenience but
defined there so any future non-tenant platform endpoint can use it too.
"""

from rest_framework.permissions import BasePermission

from .context import resolve_tenant_context
from .models import MembershipRole, MembershipStatus


class HasTenantContext(BasePermission):
    """
    Requires a valid X-Tenant-ID header naming a tenant the authenticated
    user actually belongs to (or is platform Super Admin for). On
    success, attaches `request.tenant` and `request.tenant_membership`
    for the view to use.

    Every future tenant-scoped endpoint (products, sales, inventory, ...)
    should include this in its permission_classes, paired with
    TenantScopedQuerySetMixin (see mixins.py) to actually apply the
    scoping to querysets.
    """

    message = "A valid tenant context is required."

    def has_permission(self, request, view):
        tenant, membership = resolve_tenant_context(request)
        if tenant is None:
            return False
        request.tenant = tenant
        request.tenant_membership = membership
        if membership is None:
            # one of the platform's own people, in somebody's shop
            from apps.platform_admin.services import note_visit

            note_visit(tenant=tenant, user=request.user)
        return True


class IsTenantOwnerOrSuperAdmin(BasePermission):
    """
    Object-level check for mutating a Tenant's own details: allowed for
    the platform Super Admin, or a member holding the OWNER role with an
    ACTIVE membership in that specific tenant.

    This is deliberately the ONLY role distinction Phase 02 enforces.
    Full role-based permissions (who can manage products, view reports,
    process refunds, ...) arrive in Phase 04; faking a fuller permission
    model now, before roles beyond OWNER/MEMBER exist, would be worse
    than not having one.
    """

    message = "Only the business owner or a platform administrator can modify this tenant."

    def has_object_permission(self, request, view, obj):
        user = request.user
        if user.is_superuser:
            return True
        return obj.memberships.filter(
            user=user,
            status=MembershipStatus.ACTIVE,
            role=MembershipRole.OWNER,
        ).exists()

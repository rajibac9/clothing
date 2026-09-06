"""
DRF permission integration for RBAC.

`HasRBACPermission` is a factory (not a plain class) because DRF's
`permission_classes` list expects concrete classes/instances, and a
permission check here always needs to know WHICH permission code it's
enforcing. This is the standard DRF pattern for a parametrized
permission — see e.g. any view below for usage:

    permission_classes = [IsAuthenticated, HasTenantContext, HasRBACPermission("roles.role.create")]

`HasTenantContext` (apps.tenants.permissions) must run first in the list
so `request.tenant` is already set — DRF evaluates permission_classes in
order and this class only reads `request.tenant`, it never resolves
tenant context itself. A view that resolves its tenant some other way
(e.g. from a URL kwarg rather than the X-Tenant-ID header) just needs to
set `request.tenant` itself before this permission runs.
"""

from rest_framework.permissions import BasePermission

from .engine import has_permission


def HasRBACPermission(code):
    class _HasRBACPermission(BasePermission):
        message = f"You do not have the '{code}' permission in this business."

        def has_permission(self, request, view):
            tenant = getattr(request, "tenant", None)
            return has_permission(request.user, tenant, code)

    _HasRBACPermission.__name__ = f"HasRBACPermission[{code}]"
    return _HasRBACPermission

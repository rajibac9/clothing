"""
Shared DRF permission classes.

`IsSuperAdmin` (permissions.py) is the first resident: a generic,
domain-agnostic platform-administrator check usable by any app. Tenant-
membership-specific permissions (HasTenantContext, IsTenantOwnerOrSuperAdmin)
live in apps/tenants/permissions.py instead, since they depend on the
Tenant/TenantMembership models.
"""

from .permissions import IsSuperAdmin

__all__ = ["IsSuperAdmin"]

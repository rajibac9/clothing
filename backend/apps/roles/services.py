"""
RBAC service layer — role CRUD and role assignment, kept out of views so
every safety check (Phase 04 spec sections 33-35, 42-44, 58) lives in
exactly one place regardless of which view eventually calls it.
"""

import logging

from django.db import transaction
from django.utils.text import slugify

from common.exceptions.exceptions import ApplicationError

from apps.tenants.models import MembershipStatus

from .models import PLATFORM_MODULE, STORE_OWNER_ROLE_CODE, SUPER_ADMIN_ROLE_CODE, Permission, Role, TenantMembershipRole

logger = logging.getLogger("erpfornepal.roles")


def _unique_role_code(tenant, name, preferred_code=None):
    base = slugify(preferred_code or name).replace("-", "_")
    if not base:
        raise ApplicationError("Could not derive a role code from the given name.")
    candidate = base
    suffix = 2
    while Role.objects.filter(tenant=tenant, code=candidate).exists():
        candidate = f"{base}_{suffix}"
        suffix += 1
    return candidate


def _validate_permission_codes(codes):
    """Returns the matching Permission queryset, or raises if any code is
    unknown or belongs to the platform-only module (Phase 04 spec
    sections 32, 42, 58 scenario 6 — no tenant-created role may ever
    carry platform-level authority)."""
    codes = set(codes)
    if not codes:
        return Permission.objects.none()

    platform_codes = {c for c in codes if c.startswith(f"{PLATFORM_MODULE}.")}
    if platform_codes:
        raise ApplicationError(f"Platform-level permissions cannot be granted to a tenant role: {sorted(platform_codes)}.")

    matched = Permission.objects.filter(code__in=codes)
    unknown = codes - set(matched.values_list("code", flat=True))
    if unknown:
        raise ApplicationError(f"Unknown permission code(s): {sorted(unknown)}.")
    return matched


def _user_holds_role_in_tenant(user, tenant, role_code):
    if user is None or tenant is None:
        return False
    if getattr(user, "is_superuser", False):
        return True
    return TenantMembershipRole.objects.filter(
        membership__tenant=tenant,
        membership__user=user,
        membership__status=MembershipStatus.ACTIVE,
        role__code=role_code,
        role__is_active=True,
    ).exists()


class RoleService:
    @staticmethod
    @transaction.atomic
    def create_custom_role(*, tenant, name, permission_codes, code=None, description=""):
        """Create a tenant's own custom role. `tenant` must not be None —
        system roles are seeded once via `manage.py seed_rbac`, never
        created through this API-facing path."""
        if tenant is None:
            raise ApplicationError("A custom role must belong to a tenant.")

        permissions = _validate_permission_codes(permission_codes)
        role = Role.objects.create(
            tenant=tenant,
            name=name,
            code=_unique_role_code(tenant, name, code),
            description=description,
            is_system=False,
        )
        role.permissions.set(permissions)
        logger.info("roles.role_created", extra={"role_id": role.pk, "tenant_id": tenant.pk})
        return role

    @staticmethod
    @transaction.atomic
    def update_role(*, role, name=None, description=None, permission_codes=None, is_active=None):
        if role.is_system:
            raise ApplicationError("System roles cannot be modified.")

        if name is not None:
            role.name = name
        if description is not None:
            role.description = description
        if is_active is not None:
            role.is_active = is_active
        role.save()

        if permission_codes is not None:
            role.permissions.set(_validate_permission_codes(permission_codes))

        logger.info("roles.role_updated", extra={"role_id": role.pk})
        return role

    @staticmethod
    @transaction.atomic
    def deactivate_role(*, role):
        """The only supported way to "remove" a custom role (Phase 04
        spec section 44) — the row and its historical assignments stay
        intact; it simply stops granting anything (see engine.py, which
        filters on roles__is_active)."""
        if role.is_system:
            raise ApplicationError("System roles cannot be deactivated.")
        if role.membership_roles.filter(membership__status=MembershipStatus.ACTIVE).exists():
            raise ApplicationError(
                "This role is assigned to at least one active membership — remove those assignments first."
            )
        role.is_active = False
        role.save(update_fields=["is_active", "updated_at"])
        logger.info("roles.role_deactivated", extra={"role_id": role.pk})
        return role

    @staticmethod
    @transaction.atomic
    def assign_role(*, membership, role, assigned_by):
        """
        Grant `role` to `membership`. The caller (a view) is responsible
        for having already checked that `assigned_by` holds
        'roles.assignment.manage' in this tenant — this method enforces
        the checks that no permission code alone can express:
        """
        if role.tenant_id is not None and role.tenant_id != membership.tenant_id:
            raise ApplicationError("This role does not belong to the membership's tenant.")
        if role.code == SUPER_ADMIN_ROLE_CODE:
            raise ApplicationError("The platform Super Admin role cannot be assigned through tenant membership.")
        if not role.is_active:
            raise ApplicationError("Cannot assign an inactive role.")
        if membership.status != MembershipStatus.ACTIVE:
            raise ApplicationError("Cannot assign a role to a membership that isn't active.")
        if role.code == STORE_OWNER_ROLE_CODE and not _user_holds_role_in_tenant(
            assigned_by, membership.tenant, STORE_OWNER_ROLE_CODE
        ):
            # Explicit anti-escalation rule (Phase 04 spec section 58):
            # granting the one role that carries every tenant-level
            # permission requires already holding it — a Cashier with
            # ordinary 'roles.assignment.manage' cannot promote anyone
            # (least of all themselves) to Store Owner.
            raise ApplicationError("Only an existing Store Owner can grant the Store Owner role.")

        assignment, _created = TenantMembershipRole.objects.get_or_create(
            membership=membership, role=role, defaults={"assigned_by": assigned_by}
        )
        logger.info(
            "roles.role_assigned",
            extra={"membership_id": membership.pk, "role_id": role.pk, "assigned_by_id": getattr(assigned_by, "pk", None)},
        )
        return assignment

    @staticmethod
    @transaction.atomic
    def remove_role(*, membership, role, removed_by):
        if role.code == STORE_OWNER_ROLE_CODE:
            other_active_owners = TenantMembershipRole.objects.filter(
                role__code=STORE_OWNER_ROLE_CODE,
                membership__tenant=membership.tenant,
                membership__status=MembershipStatus.ACTIVE,
            ).exclude(membership=membership)
            if not other_active_owners.exists():
                raise ApplicationError("Cannot remove the tenant's only active Store Owner.")
            if not _user_holds_role_in_tenant(removed_by, membership.tenant, STORE_OWNER_ROLE_CODE):
                raise ApplicationError("Only an existing Store Owner can remove the Store Owner role.")

        deleted, _ = TenantMembershipRole.objects.filter(membership=membership, role=role).delete()
        logger.info("roles.role_removed", extra={"membership_id": membership.pk, "role_id": role.pk})
        return deleted > 0

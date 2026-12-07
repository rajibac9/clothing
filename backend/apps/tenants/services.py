"""
Tenant service layer.

The single choke point for tenant lifecycle operations that touch more
than one table, so they (a) stay transactional — never a Tenant left
behind with no owner, or a membership pointing at a half-created Tenant —
and (b) are the one place a later phase hooks real audit logging into
(Phase 02 spec section 42: audit logging itself isn't built yet, but
routing every mutation through here rather than scattering
`Tenant.objects.create()` calls across views means there's exactly one
place to add it later).
"""

import logging

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from .models import MembershipRole, MembershipStatus, Tenant, TenantMembership, TenantStatus
from .utils import generate_unique_slug

logger = logging.getLogger("erpfornepal.tenants")


class TenantService:
    @staticmethod
    @transaction.atomic
    def create_tenant(*, name, owner, slug=None, status=TenantStatus.TRIAL, **extra_fields):
        """
        Create a Tenant and grant `owner` its initial OWNER membership,
        atomically. If granting the membership fails for any reason, the
        Tenant creation rolls back with it — there is no code path that
        leaves an ownerless Tenant behind.
        """
        tenant = Tenant(
            name=name,
            slug=generate_unique_slug(name, slug),
            status=status,
            **extra_fields,
        )
        tenant.full_clean()
        tenant.save()

        TenantService.add_member(tenant=tenant, user=owner, role=MembershipRole.OWNER)

        logger.info(
            "tenant.created",
            extra={"tenant_public_id": str(tenant.public_id), "tenant_slug": tenant.slug, "owner_id": owner.pk},
        )
        return tenant

    @staticmethod
    @transaction.atomic
    def add_member(*, tenant, user, role=MembershipRole.MEMBER, status=MembershipStatus.ACTIVE):
        """
        Grant `user` membership in `tenant`.

        Raises if the user is already a member — in any status, including
        SUSPENDED or REMOVED. Reinstating an existing membership is a
        distinct operation (not built in Phase 02): conflating "add a new
        member" with "reactivate a removed one" would make both harder to
        reason about.
        """
        if TenantMembership.objects.filter(tenant=tenant, user=user).exists():
            raise ApplicationError(f"{user} is already a member of {tenant}.")

        membership = TenantMembership.objects.create(
            tenant=tenant,
            user=user,
            role=role,
            status=status,
            joined_at=timezone.now() if status == MembershipStatus.ACTIVE else None,
        )
        logger.info(
            "tenant.member_added",
            extra={
                "tenant_public_id": str(tenant.public_id),
                "user_id": user.pk,
                "role": role,
                "status": status,
            },
        )
        return membership

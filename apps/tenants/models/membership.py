"""
TenantMembership — the join between a platform User and a Tenant.

Like Tenant, this does NOT inherit TenantOwnedModel: it belongs to the
platform layer that *defines* tenant isolation, not to business data
owned within one tenant.

A user may hold at most one membership row per tenant (see the unique
constraint below) — leaving and rejoining a tenant is expected to reuse
that row via a status transition, not create a second one. Phase 02 does
not implement that reinstatement flow; TenantService.add_member() simply
refuses to create a second membership for the same (user, tenant) pair.
"""

from django.conf import settings as django_settings
from django.db import models

from .choices import MembershipRole, MembershipStatus


class TenantMembershipQuerySet(models.QuerySet):
    def active(self):
        return self.filter(status=MembershipStatus.ACTIVE)


class TenantMembership(models.Model):
    user = models.ForeignKey(
        django_settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="tenant_memberships",
    )
    tenant = models.ForeignKey(
        "tenants.Tenant",
        on_delete=models.CASCADE,
        related_name="memberships",
    )
    role = models.CharField(max_length=16, choices=MembershipRole.choices, default=MembershipRole.MEMBER)
    status = models.CharField(
        max_length=16,
        choices=MembershipStatus.choices,
        default=MembershipStatus.ACTIVE,
        db_index=True,
    )
    joined_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="When this membership became ACTIVE. Null while only invited.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = TenantMembershipQuerySet.as_manager()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "tenant"], name="unique_membership_per_user_tenant"),
        ]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["user", "status"]),
        ]

    def __str__(self):
        return f"{self.user} @ {self.tenant} ({self.role})"

    @property
    def is_active(self):
        return self.status == MembershipStatus.ACTIVE

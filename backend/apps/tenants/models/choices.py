"""
Lifecycle enums shared by Tenant and TenantMembership.

Kept in their own module (rather than defined inline on each model) so
`tenant.py` and `membership.py` can both depend on them without importing
each other — Tenant needs MembershipStatus to answer "which tenants can
this user see", and that must not require importing the TenantMembership
model class itself.
"""

from django.db import models


class TenantStatus(models.TextChoices):
    TRIAL = "trial", "Trial"
    ACTIVE = "active", "Active"
    SUSPENDED = "suspended", "Suspended"
    INACTIVE = "inactive", "Inactive"

    @classmethod
    def accessible_statuses(cls):
        """Statuses under which a tenant's normal business operations may run."""
        return (cls.ACTIVE, cls.TRIAL)


class MembershipRole(models.TextChoices):
    """
    Deliberately minimal for Phase 02: just enough to answer "can this
    person change the business's own details" (OWNER) versus not (MEMBER).
    Full role-based access control (Manager, Cashier, Accountant, ...)
    arrives in Phase 04 — inventing a fuller role set now, before any
    permission actually checks it, would just be dead configuration.
    """

    OWNER = "owner", "Owner"
    MEMBER = "member", "Member"


class MembershipStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    INVITED = "invited", "Invited"
    SUSPENDED = "suspended", "Suspended"
    REMOVED = "removed", "Removed"

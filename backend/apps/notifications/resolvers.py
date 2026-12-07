"""
Server-side resolution helpers — never trust a client-supplied id or
role name (Development Rule: RBAC only). Everything here answers "who is
actually allowed to receive this" from data already in the database.
"""

from apps.businesses.models import BusinessProfile
from apps.roles.engine import users_with_permission


def resolve_business(tenant):
    """The tenant's own `BusinessProfile`, or `None` if one hasn't been
    created yet (a tenant may exist — Phase 02 — before Phase 05's setup
    step runs). `AlertRule` lookups simply fall back to
    `constants.DEFAULT_ALERT_RULES` when this is `None`."""
    if tenant is None:
        return None
    return BusinessProfile.objects.filter(tenant=tenant).first()


def recipients_for_permission(tenant, permission_code, *, exclude_user_ids=()):
    """Every active tenant member holding `permission_code` — the ONLY
    sanctioned way this app decides "who should be notified" (spec
    section 53: never role names, never a blind broadcast). Thin wrapper
    over `apps.roles.engine.users_with_permission` so a caller here never
    re-implements RBAC resolution.
    """
    if not permission_code:
        return []
    qs = users_with_permission(tenant, permission_code)
    if exclude_user_ids:
        qs = qs.exclude(pk__in=exclude_user_ids)
    return list(qs)

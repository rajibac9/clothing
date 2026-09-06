"""
Tenant context resolution.

Answers "what tenant is this request operating on?" — the one function
every tenant-scoped code path (permissions, views, and any future
middleware) should call rather than re-deriving the answer itself.

WHY THIS IS NOT DJANGO MIDDLEWARE:

Django's own AuthenticationMiddleware only populates request.user for
session-based auth, at the middleware stage, before the view runs. DRF's
own authentication classes (including token/JWT schemes a later phase is
likely to add) run *after* middleware, inside the view's dispatch cycle —
so a middleware-based "resolve the tenant from request.user" would work
today (SessionAuthentication) and silently stop working the day
TokenAuthentication or JWT is added, because request.user would still be
AnonymousUser at middleware time.

Resolving tenant context here — called from a DRF permission class
(HasTenantContext, in permissions.py) that a view opts into explicitly —
runs inside DRF's dispatch cycle after authentication has actually
happened, so it's correct regardless of which authentication backend is
configured. It's also opt-in per view rather than forced on every
request, which matters because platform-level endpoints (health checks,
future auth endpoints, system administration) have no tenant to resolve
and must not be made to pay for — or fail because of — tenant resolution
they don't need.
"""

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework.exceptions import NotFound, PermissionDenied

from .models import MembershipStatus, Tenant

# The client may say "act as this tenant" — via this header — for
# navigation/selection purposes. It is NEVER trusted as proof of
# authorization; every value read from it is verified against the
# authenticated user's actual, active membership below.
TENANT_HEADER = "HTTP_X_TENANT_ID"


def resolve_tenant_context(request):
    """
    Resolve (tenant, membership) for the current request from the
    X-Tenant-ID header.

    Returns (None, None) if the caller didn't ask for a tenant context at
    all — most endpoints don't need one. Raises a DRF exception (safe to
    let propagate out of a permission check — DRF's dispatch cycle
    catches it the same as any view exception) if a tenant WAS requested
    but the caller isn't authorized for it.

    A single ambiguous response — 404 — covers "no such tenant",
    "not a member", "suspended membership", and "removed membership"
    alike: the caller must never be able to distinguish "wrong ID" from
    "right ID, not yours" (see Phase 02 spec sections 25 and 31 on IDOR
    protection).
    """
    raw_public_id = request.META.get(TENANT_HEADER)
    if not raw_public_id:
        return None, None

    user = getattr(request, "user", None)
    if user is None or not user.is_authenticated:
        raise PermissionDenied("Authentication required.")

    try:
        tenant = Tenant.objects.get(public_id=raw_public_id)
    except (Tenant.DoesNotExist, ValueError, TypeError, DjangoValidationError):
        # Malformed UUID, unknown tenant, or someone else's tenant — all
        # look identical from the outside.
        raise NotFound("Tenant not found.")

    if user.is_superuser:
        # Platform Super Admin may inspect/operate on any tenant,
        # including a suspended one (e.g. to manage its status) — see
        # Phase 02 spec section 16.
        return tenant, None

    membership = tenant.memberships.filter(user=user).first()
    if membership is None or membership.status != MembershipStatus.ACTIVE:
        raise NotFound("Tenant not found.")

    if not tenant.is_accessible:
        raise PermissionDenied("This business is not currently active.")

    return tenant, membership

"""
Tenant API views.

    GET/POST   /api/v1/tenants/
    GET/PATCH  /api/v1/tenants/{public_id}/
    GET        /api/v1/tenants/current/            (requires X-Tenant-ID)
    GET        /api/v1/tenants/{public_id}/members/
"""

from rest_framework import generics, mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.mixins import SuccessEnvelopeMixin
from common.permissions import IsSuperAdmin

from .models import Tenant
from .permissions import HasTenantContext, IsTenantOwnerOrSuperAdmin
from .serializers import (
    TenantContextSerializer,
    TenantCreateSerializer,
    TenantMembershipSerializer,
    TenantSerializer,
)


class TenantViewSet(
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """
    No destroy action: tenants are never hard-deleted through the API —
    see Tenant.status for lifecycle management instead (Phase 02 spec
    section 20).
    """

    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        user = self.request.user
        # Platform Super Admins can see every tenant (this is the "manage
        # tenants" capability from Phase 02 spec section 16); everyone
        # else sees only tenants where they hold an ACTIVE membership.
        # Never any other way to reach a tenant's data through this API.
        if user.is_superuser:
            return Tenant.objects.all()
        return Tenant.objects.for_user(user)

    def get_serializer_class(self):
        if self.action == "create":
            return TenantCreateSerializer
        return TenantSerializer

    def get_permissions(self):
        if self.action == "create":
            # Self-service business signup is explicitly out of scope for
            # Phase 02 (spec section 26) — tenant creation is a platform
            # operation for now.
            return [IsAuthenticated(), IsSuperAdmin()]
        if self.action in ("update", "partial_update"):
            return [IsAuthenticated(), IsTenantOwnerOrSuperAdmin()]
        return [IsAuthenticated()]


class TenantCurrentView(SuccessEnvelopeMixin, APIView):
    """
    GET /api/v1/tenants/current/

    Resolves and returns the tenant selected via the X-Tenant-ID header —
    the concrete demonstration of tenant-context resolution that every
    future tenant-scoped endpoint (products, sales, inventory, ...)
    builds on the same way.
    """

    permission_classes = [IsAuthenticated, HasTenantContext]

    def get(self, request, *args, **kwargs):
        serializer = TenantContextSerializer(
            {"tenant": request.tenant, "membership": request.tenant_membership},
            context={"request": request},
        )
        return Response(serializer.data)


class TenantMemberListView(generics.ListAPIView):
    """
    GET /api/v1/tenants/{public_id}/members/

    Visible to any ACTIVE member of the tenant, or a platform Super Admin.
    Role-scoped visibility (e.g. only Owners see the full roster) arrives
    with Phase 04's RBAC — not faked here.
    """

    serializer_class = TenantMembershipSerializer
    permission_classes = [IsAuthenticated]

    def _visible_tenants(self):
        user = self.request.user
        return Tenant.objects.all() if user.is_superuser else Tenant.objects.for_user(user)

    def get_queryset(self):
        tenant = generics.get_object_or_404(self._visible_tenants(), public_id=self.kwargs["public_id"])
        return tenant.memberships.select_related("user").order_by("joined_at")

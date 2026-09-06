"""
RBAC API views.

    GET             /api/v1/permissions/
    GET/POST        /api/v1/roles/
    GET/PATCH/DELETE /api/v1/roles/{id}/
    PATCH           /api/v1/tenants/{tenant_public_id}/members/{membership_id}/roles/

DELETE on a role is a soft delete (deactivation) under the hood — see
RoleService.deactivate_role. `RoleViewSet` implements create/update/
destroy itself rather than via DRF's Create/Update/DestroyModelMixin:
the write serializers (RoleCreateSerializer/RoleUpdateSerializer) exist
purely to validate input shape, while the actual object is produced by
RoleService and represented back to the client with RoleSerializer —
mixing those two concerns into one ModelSerializer would have made the
"never let clients write is_system/tenant/code directly" boundary far
less explicit.
"""

from django.db.models import Q
from rest_framework import generics, mixins, viewsets
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.mixins import SuccessEnvelopeMixin

from apps.tenants.context import resolve_tenant_context
from apps.tenants.models import Tenant, TenantMembership
from apps.tenants.permissions import HasTenantContext

from .engine import has_permission
from .models import Permission, Role
from .permissions import HasRBACPermission
from .serializers import (
    PermissionSerializer,
    RoleAssignmentActionSerializer,
    RoleCreateSerializer,
    RoleSerializer,
    RoleUpdateSerializer,
)
from .services import RoleService


class PermissionListView(generics.ListAPIView):
    """
    Read-only catalog of every permission definition — tenant admins may
    browse this to build custom roles, but never write to it (Phase 04
    spec sections 31, 37, 41).

    Unpaginated: the catalog is a small, bounded, rarely-changing
    reference dataset (a few dozen rows), and a role-builder UI wants
    the whole thing in one response to render grouped by module (spec
    section 51) — truncating it via the project's default pagination
    would actively break that use case, unlike an ordinary growing
    collection (tenants, future products, ...).
    """

    permission_classes = [IsAuthenticated]
    serializer_class = PermissionSerializer
    queryset = Permission.objects.all()
    pagination_class = None


class RoleViewSet(
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return RoleCreateSerializer
        if self.action in ("update", "partial_update"):
            return RoleUpdateSerializer
        return RoleSerializer

    def get_permissions(self):
        if self.action == "create":
            return [IsAuthenticated(), HasTenantContext(), HasRBACPermission("roles.role.create")()]
        if self.action in ("update", "partial_update"):
            return [IsAuthenticated(), HasTenantContext(), HasRBACPermission("roles.role.update")()]
        if self.action == "destroy":
            return [IsAuthenticated(), HasTenantContext(), HasRBACPermission("roles.role.delete")()]
        return [IsAuthenticated()]

    def get_queryset(self):
        # Read access doesn't require HasTenantContext (a caller may
        # legitimately just want the system-role catalog without having
        # selected a business yet) — resolved directly here instead, so
        # list/retrieve degrade gracefully to "system roles only" with no
        # header, while still enforcing normal tenant authorization if one
        # IS supplied (an invalid/foreign tenant header still 404s/403s,
        # via resolve_tenant_context's own exceptions).
        tenant, _ = resolve_tenant_context(self.request)
        base = Role.objects.filter(is_active=True)
        if tenant is not None:
            return base.filter(Q(is_system=True) | Q(tenant=tenant))
        return base.filter(is_system=True)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        role = RoleService.create_custom_role(tenant=request.tenant, **serializer.validated_data)
        return Response(RoleSerializer(role).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        role = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        role = RoleService.update_role(role=role, **serializer.validated_data)
        return Response(RoleSerializer(role).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        role = self.get_object()
        RoleService.deactivate_role(role=role)
        return Response(status=204)


class MembershipRoleAssignmentView(SuccessEnvelopeMixin, APIView):
    """
    PATCH /api/v1/tenants/{tenant_public_id}/members/{membership_id}/roles/

        {"action": "assign", "role_code": "CASHIER"}
        {"action": "remove", "role_code": "CASHIER"}

    Tenant-scoped by the URL itself (mirrors
    apps.tenants.views.TenantMemberListView) rather than the X-Tenant-ID
    header — this IS the tenant/membership being acted on, not a
    separately-selected "current" business.
    """

    permission_classes = [IsAuthenticated]

    def _visible_tenant(self, request, tenant_public_id):
        visible = Tenant.objects.all() if request.user.is_superuser else Tenant.objects.for_user(request.user)
        return generics.get_object_or_404(visible, public_id=tenant_public_id)

    def patch(self, request, tenant_public_id, membership_id):
        tenant = self._visible_tenant(request, tenant_public_id)

        if not has_permission(request.user, tenant, "roles.assignment.manage"):
            raise PermissionDenied("You do not have permission to manage role assignments in this business.")

        membership = generics.get_object_or_404(TenantMembership, pk=membership_id, tenant=tenant)

        serializer = RoleAssignmentActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        role = generics.get_object_or_404(
            Role.objects.filter(Q(is_system=True) | Q(tenant=tenant)),
            code=serializer.validated_data["role_code"],
        )

        if serializer.validated_data["action"] == "assign":
            RoleService.assign_role(membership=membership, role=role, assigned_by=request.user)
            message = f"Role '{role.name}' assigned."
        else:
            RoleService.remove_role(membership=membership, role=role, removed_by=request.user)
            message = f"Role '{role.name}' removed."

        return Response(
            {"message": message, "roles": list(membership.roles.values_list("code", flat=True))}
        )

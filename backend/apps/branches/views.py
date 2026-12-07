"""
    GET/POST         /api/v1/branches/
    GET/PATCH/DELETE /api/v1/branches/{id}/

DELETE deactivates (see BranchService.deactivate_branch) — branches are
never hard-deleted, since future sales/inventory/employee records will
reference them (Phase 05 spec sections 14, 23).
"""

from rest_framework import mixins, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.businesses.models import BusinessProfile
from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from .models import Branch
from .serializers import BranchCreateSerializer, BranchSerializer, BranchUpdateSerializer
from .services import BranchService


class BranchViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Branch.objects.select_related("business", "business__tenant").all()
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return BranchCreateSerializer
        if self.action in ("update", "partial_update"):
            return BranchUpdateSerializer
        return BranchSerializer

    def get_permissions(self):
        code = {
            "create": "branches.branch.create",
            "update": "branches.branch.update",
            "partial_update": "branches.branch.update",
            "destroy": "branches.branch.delete",
        }.get(self.action, "branches.branch.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        is_active = self.request.query_params.get("is_active")
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() in ("true", "1", "yes"))
        return queryset

    def _current_business(self, request):
        try:
            return BusinessProfile.objects.get(tenant=request.tenant)
        except BusinessProfile.DoesNotExist:
            raise ValidationError(
                {"detail": "This tenant has no business profile yet — create one via POST /api/v1/business/ first."}
            )

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        branch = BranchService.create_branch(business=self._current_business(request), **serializer.validated_data)
        return Response(BranchSerializer(branch).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        branch = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        promote_to_default = data.pop("is_default", False)

        if data:
            branch = BranchService.update_branch(branch=branch, **data)
        if promote_to_default:
            branch = BranchService.set_default_branch(business=branch.business, branch=branch)

        return Response(BranchSerializer(branch).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        branch = self.get_object()
        BranchService.deactivate_branch(branch=branch)
        return Response(status=204)

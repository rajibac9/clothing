"""
    GET/POST         /api/v1/warehouses/
    GET/PATCH/DELETE /api/v1/warehouses/{id}/

Supports `?is_active=true` and `?branch=<branch public_id>` filtering —
both applied on top of the tenant-scoped queryset, so neither can be
used to see another tenant's warehouses (Phase 05 spec section 31).
"""

from django.shortcuts import get_object_or_404
from rest_framework import mixins, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.branches.models import Branch
from apps.businesses.models import BusinessProfile
from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from .models import Warehouse
from .serializers import WarehouseCreateSerializer, WarehouseSerializer, WarehouseUpdateSerializer
from .services import WarehouseService


class WarehouseViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Warehouse.objects.select_related("business", "business__tenant", "branch").all()
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return WarehouseCreateSerializer
        if self.action in ("update", "partial_update"):
            return WarehouseUpdateSerializer
        return WarehouseSerializer

    def get_permissions(self):
        code = {
            "create": "warehouses.warehouse.create",
            "update": "warehouses.warehouse.update",
            "partial_update": "warehouses.warehouse.update",
            "destroy": "warehouses.warehouse.delete",
        }.get(self.action, "warehouses.warehouse.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        is_active = self.request.query_params.get("is_active")
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() in ("true", "1", "yes"))
        branch_public_id = self.request.query_params.get("branch")
        if branch_public_id:
            queryset = queryset.filter(branch__public_id=branch_public_id)
        return queryset

    def _current_business(self, request):
        try:
            return BusinessProfile.objects.get(tenant=request.tenant)
        except BusinessProfile.DoesNotExist:
            raise ValidationError(
                {"detail": "This tenant has no business profile yet — create one via POST /api/v1/business/ first."}
            )

    def _resolve_branch(self, business, branch_id):
        """None means 'no branch supplied' or 'explicitly cleared' —
        callers distinguish those cases themselves. Never trusts a raw
        branch_id without checking it belongs to THIS business."""
        if branch_id is None:
            return None
        return get_object_or_404(Branch, public_id=branch_id, business=business)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        business = self._current_business(request)
        branch = self._resolve_branch(business, data.pop("branch_id", None))
        warehouse = WarehouseService.create_warehouse(business=business, branch=branch, **data)
        return Response(WarehouseSerializer(warehouse).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        warehouse = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        promote_to_default = data.pop("is_default", False)

        update_kwargs = data
        if "branch_id" in data:
            branch_id = update_kwargs.pop("branch_id")
            update_kwargs["branch"] = self._resolve_branch(warehouse.business, branch_id)

        if update_kwargs:
            warehouse = WarehouseService.update_warehouse(warehouse=warehouse, **update_kwargs)
        if promote_to_default:
            warehouse = WarehouseService.set_default_warehouse(business=warehouse.business, warehouse=warehouse)

        return Response(WarehouseSerializer(warehouse).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        warehouse = self.get_object()
        WarehouseService.deactivate_warehouse(warehouse=warehouse)
        return Response(status=204)

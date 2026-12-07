"""
Unit visibility mirrors apps.roles.views.RoleViewSet exactly (system +
tenant-scoped custom rows) rather than using
apps.tenants.mixins.TenantScopedQuerySetMixin — Unit isn't a
single-tenant-owned model (see apps/products/models/unit.py), so that
mixin's plain `.for_tenant()` scoping doesn't apply here.
"""

from django.db.models import Q
from rest_framework import filters, mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.context import resolve_tenant_context
from apps.tenants.permissions import HasTenantContext

from ..models import Unit
from ..serializers import UnitCreateSerializer, UnitSerializer, UnitUpdateSerializer
from ..services import UnitService


class UnitViewSet(
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["name", "code", "symbol"]
    ordering_fields = ["name", "code", "created_at"]
    ordering = ["name"]

    def get_serializer_class(self):
        if self.action == "create":
            return UnitCreateSerializer
        if self.action in ("update", "partial_update"):
            return UnitUpdateSerializer
        return UnitSerializer

    def get_permissions(self):
        code = {
            "create": "products.unit.create",
            "update": "products.unit.update",
            "partial_update": "products.unit.update",
            "destroy": "products.unit.delete",
        }.get(self.action, "products.unit.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        tenant, _ = resolve_tenant_context(self.request)
        if tenant:
            queryset = Unit.objects.filter(Q(tenant__isnull=True) | Q(tenant=tenant))
        else:
            queryset = Unit.objects.filter(tenant__isnull=True)

        is_active = self.request.query_params.get("is_active")
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() in ("true", "1", "yes"))
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        unit = UnitService.create_unit(tenant=request.tenant, **serializer.validated_data)
        return Response(UnitSerializer(unit).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        unit = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        unit = UnitService.update_unit(unit=unit, **serializer.validated_data)
        return Response(UnitSerializer(unit).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        unit = self.get_object()
        UnitService.deactivate_unit(unit=unit)
        return Response(status=204)

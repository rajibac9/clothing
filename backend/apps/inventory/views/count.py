"""
    GET/POST         /api/v1/inventory/counts/
    GET              /api/v1/inventory/counts/{id}/
    POST             /api/v1/inventory/counts/{id}/count-lines/   set/update counted_quantity per line
    POST             /api/v1/inventory/counts/{id}/finalize/
    POST             /api/v1/inventory/counts/{id}/cancel/
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.products.piece_fields import piece_prefetch
from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import StockCount
from ..serializers import StockCountCreateSerializer, StockCountSerializer, StockCountSetQuantitiesSerializer
from ..services import cancel_count, create_count, finalize_count, set_counted_quantities
from .resolvers import resolve_item, resolve_warehouse


class StockCountViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = StockCount.objects.select_related("warehouse", "created_by", "finalized_by").prefetch_related(
        *piece_prefetch("lines", "item")
    )
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return StockCountCreateSerializer
        return StockCountSerializer

    def get_permissions(self):
        code = {
            "create": "inventory.count.create",
            "count_lines": "inventory.count.create",
            "finalize": "inventory.count.finalize",
            "cancel": "inventory.count.create",
        }.get(self.action, "inventory.count.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("warehouse"):
            queryset = queryset.filter(warehouse__public_id=params["warehouse"])
        return queryset.order_by("-created_at")

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        warehouse = resolve_warehouse(request.tenant, data.pop("warehouse_id"))
        items = [resolve_item(request.tenant, raw.get("product_id"), raw.get("variant_id")) for raw in data.pop("items")]
        count = create_count(tenant=request.tenant, warehouse=warehouse, items=items, created_by=request.user, **data)
        return Response(StockCountSerializer(count).data, status=201)

    @action(detail=True, methods=["post"], url_path="count-lines")
    def count_lines(self, request, public_id=None):
        count = self.get_object()
        serializer = StockCountSetQuantitiesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        quantities = {}
        for raw in serializer.validated_data["lines"]:
            item = resolve_item(request.tenant, raw.get("product_id"), raw.get("variant_id"))
            quantities[item.pk] = raw["counted_quantity"]
        count = set_counted_quantities(count=count, quantities=quantities)
        return Response(StockCountSerializer(count).data)

    @action(detail=True, methods=["post"])
    def finalize(self, request, public_id=None):
        count = finalize_count(count=self.get_object(), finalized_by=request.user)
        return Response(StockCountSerializer(count).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, public_id=None):
        count = cancel_count(count=self.get_object())
        return Response(StockCountSerializer(count).data)

"""
    GET/POST         /api/v1/inventory/transfers/
    GET/PATCH        /api/v1/inventory/transfers/{id}/     PATCH only while DRAFT
    POST             /api/v1/inventory/transfers/{id}/approve/
    POST             /api/v1/inventory/transfers/{id}/complete/
    POST             /api/v1/inventory/transfers/{id}/cancel/

No DELETE — a transfer's lifecycle is exclusively approve/complete/
cancel (see services/transfers.py's VALID_TRANSFER_TRANSITIONS); a
transfer is never removed, matching this project's "history stays"
convention for anything ledger-adjacent.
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

from ..models import StockTransfer
from ..serializers import StockTransferCreateSerializer, StockTransferSerializer, StockTransferUpdateSerializer
from ..services import approve_transfer, cancel_transfer, complete_transfer, create_transfer, update_transfer
from .resolvers import resolve_item, resolve_warehouse


class StockTransferViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = StockTransfer.objects.select_related("source_warehouse", "destination_warehouse", "requested_by").prefetch_related(
        *piece_prefetch("lines", "item")
    )
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return StockTransferCreateSerializer
        if self.action == "partial_update":
            return StockTransferUpdateSerializer
        return StockTransferSerializer

    def get_permissions(self):
        code = {
            "create": "inventory.transfer.create",
            "partial_update": "inventory.transfer.create",
            "approve": "inventory.transfer.approve",
            "complete": "inventory.transfer.complete",
            "cancel": "inventory.transfer.cancel",
        }.get(self.action, "inventory.transfer.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("source_warehouse"):
            queryset = queryset.filter(source_warehouse__public_id=params["source_warehouse"])
        if params.get("destination_warehouse"):
            queryset = queryset.filter(destination_warehouse__public_id=params["destination_warehouse"])
        return queryset.order_by("-created_at")

    def _resolve_lines(self, tenant, raw_lines):
        lines = []
        for raw in raw_lines:
            item = resolve_item(tenant, raw.get("product_id"), raw.get("variant_id"))
            lines.append({"item": item, "quantity": raw["quantity"]})
        return lines

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        source = resolve_warehouse(request.tenant, data.pop("source_warehouse_id"))
        destination = resolve_warehouse(request.tenant, data.pop("destination_warehouse_id"))
        lines = self._resolve_lines(request.tenant, data.pop("lines"))
        transfer = create_transfer(
            tenant=request.tenant, source_warehouse=source, destination_warehouse=destination,
            lines=lines, requested_by=request.user, **data,
        )
        return Response(StockTransferSerializer(transfer).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        transfer = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        if "lines" in data:
            data["lines"] = self._resolve_lines(request.tenant, data.pop("lines"))
        transfer = update_transfer(transfer=transfer, **data)
        return Response(StockTransferSerializer(transfer).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    @action(detail=True, methods=["post"])
    def approve(self, request, public_id=None):
        transfer = approve_transfer(transfer=self.get_object(), approved_by=request.user)
        return Response(StockTransferSerializer(transfer).data)

    @action(detail=True, methods=["post"])
    def complete(self, request, public_id=None):
        transfer = complete_transfer(transfer=self.get_object(), completed_by=request.user)
        return Response(StockTransferSerializer(transfer).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, public_id=None):
        transfer = cancel_transfer(transfer=self.get_object(), cancelled_by=request.user)
        return Response(StockTransferSerializer(transfer).data)

"""
    GET/POST         /api/v1/returns/                     ?sales_order= ?status=
    GET/DELETE       /api/v1/returns/{id}/                 DELETE only while DRAFT (removes the whole draft)
    GET/POST         /api/v1/returns/{id}/lines/           POST only while DRAFT
    DELETE           /api/v1/returns/{id}/lines/{line_id}/ DRAFT only
    POST             /api/v1/returns/{id}/submit/          DRAFT -> REQUESTED
    POST             /api/v1/returns/{id}/approve/         REQUESTED -> APPROVED
    POST             /api/v1/returns/{id}/reject/          REQUESTED/APPROVED -> REJECTED (rejection_reason required)
    POST             /api/v1/returns/{id}/receive/         APPROVED -> RECEIVED (posts Phase 08 return_stock() per
                                                            restockable line)
    POST             /api/v1/returns/{id}/complete/        RECEIVED -> COMPLETED (issues the refund via Phase 14)
    POST             /api/v1/returns/{id}/cancel/          DRAFT/REQUESTED/APPROVED -> CANCELLED

No PATCH on the header — a SalesReturn moves forward only through the
explicit lifecycle actions above (Development Rule 38's one-way,
fully-user-driven shape — see ReturnStatus's own docstring).
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.products.piece_fields import piece_prefetch
from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import SalesReturn
from ..resolvers import resolve_return_reason, resolve_sales_order, resolve_sales_order_line, resolve_warehouse
from ..serializers import RejectReturnSerializer, SalesReturnCreateSerializer, SalesReturnLineInputSerializer, SalesReturnSerializer
from ..services import (
    add_return_line,
    approve_return,
    cancel_return,
    complete_return,
    create_sales_return,
    receive_return,
    reject_return,
    remove_return_line,
    submit_return,
)


class SalesReturnViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = SalesReturn.objects.select_related("sales_order", "warehouse").prefetch_related("lines__reason", *piece_prefetch("lines", "sales_order_line"))
    serializer_class = SalesReturnSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return SalesReturnCreateSerializer
        return SalesReturnSerializer

    def get_permissions(self):
        code = {
            "create": "returns.return.create",
            "destroy": "returns.return.cancel",
            "add_line": "returns.return.create",
            "remove_line": "returns.return.create",
            "submit": "returns.return.submit",
            "approve": "returns.return.approve",
            "reject": "returns.return.reject",
            "receive": "returns.return.receive",
            "complete": "returns.return.complete",
            "cancel": "returns.return.cancel",
        }.get(self.action, "returns.return.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("sales_order"):
            queryset = queryset.filter(sales_order__public_id=params["sales_order"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        return queryset.order_by("-created_at")

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        sales_order = resolve_sales_order(request.tenant, data.pop("sales_order_id"))
        warehouse = resolve_warehouse(request.tenant, data.pop("warehouse_id", None))
        raw_lines = data.pop("lines", [])
        lines = [
            {
                "sales_order_line": resolve_sales_order_line(sales_order, line["sales_order_line_id"]),
                "reason": resolve_return_reason(request.tenant, line["reason_id"]),
                "quantity": line["quantity"],
                "is_restockable": line["is_restockable"],
                "condition_notes": line["condition_notes"],
            }
            for line in raw_lines
        ]
        sales_return = create_sales_return(
            tenant=request.tenant, sales_order=sales_order, warehouse=warehouse, created_by=request.user, lines=lines, **data
        )
        return Response(SalesReturnSerializer(sales_return).data, status=201)

    def destroy(self, request, *args, **kwargs):
        cancel_return(sales_return=self.get_object(), cancelled_by=request.user)
        return Response(status=204)

    @action(detail=True, methods=["post"], url_path="lines")
    def add_line(self, request, public_id=None):
        sales_return = self.get_object()
        serializer = SalesReturnLineInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        sales_order_line = resolve_sales_order_line(sales_return.sales_order, data.pop("sales_order_line_id"))
        reason = resolve_return_reason(request.tenant, data.pop("reason_id"))
        add_return_line(sales_return=sales_return, sales_order_line=sales_order_line, reason=reason, **data)
        sales_return.refresh_from_db()
        return Response(SalesReturnSerializer(sales_return).data, status=201)

    @action(detail=True, methods=["delete"], url_path="lines/(?P<line_id>[0-9]+)")
    def remove_line(self, request, public_id=None, line_id=None):
        sales_return = self.get_object()
        line = sales_return.lines.filter(pk=line_id).first()
        if line is None:
            from rest_framework.exceptions import NotFound

            raise NotFound("This return line was not found.")
        remove_return_line(line=line)
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def submit(self, request, public_id=None):
        sales_return = submit_return(sales_return=self.get_object(), actor=request.user)
        return Response(SalesReturnSerializer(sales_return).data)

    @action(detail=True, methods=["post"])
    def approve(self, request, public_id=None):
        sales_return = approve_return(sales_return=self.get_object(), approved_by=request.user)
        return Response(SalesReturnSerializer(sales_return).data)

    @action(detail=True, methods=["post"])
    def reject(self, request, public_id=None):
        serializer = RejectReturnSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        sales_return = reject_return(sales_return=self.get_object(), rejected_by=request.user, **serializer.validated_data)
        return Response(SalesReturnSerializer(sales_return).data)

    @action(detail=True, methods=["post"])
    def receive(self, request, public_id=None):
        sales_return = receive_return(sales_return=self.get_object(), received_by=request.user)
        return Response(SalesReturnSerializer(sales_return).data)

    @action(detail=True, methods=["post"])
    def complete(self, request, public_id=None):
        sales_return = complete_return(sales_return=self.get_object(), actor=request.user)
        return Response(SalesReturnSerializer(sales_return).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, public_id=None):
        sales_return = cancel_return(sales_return=self.get_object(), cancelled_by=request.user)
        return Response(SalesReturnSerializer(sales_return).data)

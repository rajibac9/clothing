"""
    GET/POST         /api/v1/sales-orders/       ?customer= ?branch= ?warehouse= ?status= ?currency= ?source=a,b ?search= ?ordering=
                                                  ?order_date_from= ?order_date_to= ?created_by=
    GET/PATCH        /api/v1/sales-orders/{id}/
    POST             /api/v1/sales-orders/{id}/confirm/
    POST             /api/v1/sales-orders/{id}/cancel/
    POST             /api/v1/sales-orders/{id}/close/
    GET/POST         /api/v1/sales-orders/{id}/lines/
    PATCH/DELETE     /api/v1/sales-orders/{id}/lines/{line_id}/

PRICE OVERRIDE (spec section 18): supplying `unit_price` on a line
(create or update) that differs from the computed list price requires
`sales.order.override_price` — checked HERE, in the view, before the
service ever runs; a plain serializer field can't express a
different-permission-per-field write gate (Development Rule 42).
"""

from django.shortcuts import get_object_or_404
from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.products.piece_fields import piece_prefetch
from apps.roles.engine import has_permission
from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import SalesOrder, SalesOrderLine
from ..services import (
    add_sales_order_line,
    cancel_sales_order,
    close_sales_order,
    confirm_sales_order,
    create_sales_order,
    remove_sales_order_line,
    update_sales_order,
    update_sales_order_line,
)
from ..serializers import (
    SalesOrderCreateSerializer,
    SalesOrderLineInputSerializer,
    SalesOrderLineSerializer,
    SalesOrderLineUpdateSerializer,
    SalesOrderSerializer,
    SalesOrderUpdateSerializer,
)
from .resolvers import resolve_branch, resolve_customer, resolve_product_variant, resolve_warehouse


class SalesOrderViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = SalesOrder.objects.select_related("customer", "warehouse", "branch", "created_by").prefetch_related(
        *piece_prefetch("lines")
    )
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = [
        "order_number",
        "customer_reference",
        "customer_name_snapshot",
        "customer_email_snapshot",
        "customer_phone_snapshot",
        "lines__sku_snapshot",
        "lines__barcode_snapshot",
        "lines__product_name_snapshot",
    ]
    ordering_fields = ["created_at", "order_date", "total_amount", "order_number"]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        if self.action == "create":
            return SalesOrderCreateSerializer
        if self.action == "partial_update":
            return SalesOrderUpdateSerializer
        return SalesOrderSerializer

    def get_permissions(self):
        code = {
            "create": "sales.order.create",
            "partial_update": "sales.order.update",
            "confirm": "sales.order.confirm",
            "cancel": "sales.order.cancel",
            "close": "sales.order.close",
            "lines": "sales.order.update",
            "line_detail": "sales.order.update",
        }.get(self.action, "sales.order.view")
        if self.action == "lines" and self.request.method == "GET":
            code = "sales.order.view"
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset().distinct()
        params = self.request.query_params
        if params.get("customer"):
            queryset = queryset.filter(customer__public_id=params["customer"])
        if params.get("branch"):
            queryset = queryset.filter(branch__public_id=params["branch"])
        if params.get("warehouse"):
            queryset = queryset.filter(warehouse__public_id=params["warehouse"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("source"):
            queryset = queryset.filter(source__in=params["source"].split(","))
        if params.get("currency"):
            queryset = queryset.filter(currency=params["currency"])
        if params.get("order_number"):
            queryset = queryset.filter(order_number__iexact=params["order_number"])
        if params.get("created_by"):
            queryset = queryset.filter(created_by__public_id=params["created_by"])
        if params.get("order_date_from"):
            queryset = queryset.filter(order_date__gte=params["order_date_from"])
        if params.get("order_date_to"):
            queryset = queryset.filter(order_date__lte=params["order_date_to"])
        return queryset

    def _check_override_permission(self, request):
        if not has_permission(request.user, request.tenant, "sales.order.override_price"):
            raise PermissionDenied("You do not have permission to override the selling price.")

    def _resolve_lines(self, request, raw_lines):
        lines = []
        for raw in raw_lines:
            product, variant = resolve_product_variant(request.tenant, raw.get("product_id"), raw.get("variant_id"))
            line = dict(raw)
            line.pop("product_id", None)
            line.pop("variant_id", None)
            if line.get("unit_price") is not None:
                self._check_override_permission(request)
                line["price_overridden_by"] = request.user
            else:
                line.pop("unit_price", None)
                line.pop("price_override_reason", None)
            line["product"] = product
            line["variant"] = variant
            lines.append(line)
        return lines

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        customer = resolve_customer(request.tenant, data.pop("customer_id", None))
        warehouse = resolve_warehouse(request.tenant, data.pop("warehouse_id"))
        branch = resolve_branch(request.tenant, data.pop("branch_id", None))
        lines = self._resolve_lines(request, data.pop("lines", []))
        sales_order = create_sales_order(
            tenant=request.tenant, customer=customer, warehouse=warehouse, branch=branch,
            created_by=request.user, lines=lines, **data,
        )
        return Response(SalesOrderSerializer(sales_order, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        sales_order = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        if "warehouse_id" in data:
            data["warehouse"] = resolve_warehouse(request.tenant, data.pop("warehouse_id"))
        if "branch_id" in data:
            data["branch"] = resolve_branch(request.tenant, data.pop("branch_id"))
        sales_order = update_sales_order(sales_order=sales_order, **data)
        return Response(SalesOrderSerializer(sales_order, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    @action(detail=True, methods=["post"])
    def confirm(self, request, public_id=None):
        so = confirm_sales_order(sales_order=self.get_object(), confirmed_by=request.user)
        return Response(SalesOrderSerializer(so, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, public_id=None):
        so = cancel_sales_order(sales_order=self.get_object(), cancelled_by=request.user)
        return Response(SalesOrderSerializer(so, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def close(self, request, public_id=None):
        so = close_sales_order(sales_order=self.get_object(), closed_by=request.user)
        return Response(SalesOrderSerializer(so, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["get", "post"])
    def lines(self, request, public_id=None):
        sales_order = self.get_object()
        if request.method == "GET":
            return Response(SalesOrderLineSerializer(sales_order.lines.all(), many=True, context=self.get_serializer_context()).data)

        serializer = SalesOrderLineInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        [resolved] = self._resolve_lines(request, [data])
        line = add_sales_order_line(sales_order=sales_order, **resolved)
        return Response(SalesOrderLineSerializer(line, context=self.get_serializer_context()).data, status=201)

    @action(detail=True, methods=["patch", "delete"], url_path="lines/(?P<line_id>[0-9]+)")
    def line_detail(self, request, public_id=None, line_id=None):
        sales_order = self.get_object()
        line = get_object_or_404(SalesOrderLine, pk=line_id, sales_order=sales_order)

        if request.method == "DELETE":
            remove_sales_order_line(line=line)
            return Response(status=204)

        serializer = SalesOrderLineUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        if "unit_price" in data:
            self._check_override_permission(request)
            data["price_overridden_by"] = request.user
        line = update_sales_order_line(line=line, **data)
        return Response(SalesOrderLineSerializer(line, context=self.get_serializer_context()).data)

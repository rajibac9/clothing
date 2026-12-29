"""
    GET/POST         /api/v1/purchase-orders/       ?supplier= ?warehouse= ?status= ?currency= ?search= ?ordering=
                                                      ?order_date_from= ?order_date_to=
                                                      ?expected_delivery_from= ?expected_delivery_to=
    GET/PATCH        /api/v1/purchase-orders/{id}/
    POST             /api/v1/purchase-orders/{id}/submit/
    POST             /api/v1/purchase-orders/{id}/approve/
    POST             /api/v1/purchase-orders/{id}/send/
    POST             /api/v1/purchase-orders/{id}/cancel/
    POST             /api/v1/purchase-orders/{id}/close/
    GET/POST         /api/v1/purchase-orders/{id}/lines/
    PATCH/DELETE     /api/v1/purchase-orders/{id}/lines/{line_id}/

No DELETE on the PurchaseOrder itself (Phase 10 spec section 51 — "Do
not hard-delete historical purchasing records"); CANCEL is the
lifecycle's only removal-shaped action.
"""

from django.shortcuts import get_object_or_404
from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.products.piece_fields import piece_prefetch
from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import PurchaseOrder, PurchaseOrderLine
from ..serializers import (
    PurchaseOrderCreateSerializer,
    PurchaseOrderLineInputSerializer,
    PurchaseOrderLineSerializer,
    PurchaseOrderLineUpdateSerializer,
    PurchaseOrderSerializer,
    PurchaseOrderUpdateSerializer,
)
from ..services import (
    add_purchase_order_line,
    approve_purchase_order,
    cancel_purchase_order,
    close_purchase_order,
    create_purchase_order,
    remove_purchase_order_line,
    send_purchase_order,
    submit_purchase_order,
    update_purchase_order,
    update_purchase_order_line,
)
from .resolvers import resolve_product_variant, resolve_supplier, resolve_supplier_product, resolve_warehouse


class PurchaseOrderViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = PurchaseOrder.objects.select_related("supplier", "warehouse", "created_by").prefetch_related(
        *piece_prefetch("lines"), "lines__supplier_product"
    )
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["po_number", "supplier_reference", "supplier__name", "lines__supplier_sku", "lines__product__name", "lines__product__sku"]
    ordering_fields = ["created_at", "order_date", "expected_delivery_date", "total_amount", "po_number"]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        if self.action == "create":
            return PurchaseOrderCreateSerializer
        if self.action == "partial_update":
            return PurchaseOrderUpdateSerializer
        return PurchaseOrderSerializer

    def get_permissions(self):
        code = {
            "create": "purchasing.purchase_order.create",
            "partial_update": "purchasing.purchase_order.update",
            "submit": "purchasing.purchase_order.submit",
            "approve": "purchasing.purchase_order.approve",
            "send": "purchasing.purchase_order.send",
            "cancel": "purchasing.purchase_order.cancel",
            "close": "purchasing.purchase_order.close",
            "lines": "purchasing.purchase_order.update",
            "line_detail": "purchasing.purchase_order.update",
        }.get(self.action, "purchasing.purchase_order.view")
        if self.action == "lines" and self.request.method == "GET":
            code = "purchasing.purchase_order.view"
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset().distinct()
        params = self.request.query_params
        if params.get("supplier"):
            queryset = queryset.filter(supplier__public_id=params["supplier"])
        if params.get("warehouse"):
            queryset = queryset.filter(warehouse__public_id=params["warehouse"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("currency"):
            queryset = queryset.filter(currency=params["currency"])
        if params.get("po_number"):
            queryset = queryset.filter(po_number__iexact=params["po_number"])
        if params.get("created_by"):
            queryset = queryset.filter(created_by__public_id=params["created_by"])
        if params.get("order_date_from"):
            queryset = queryset.filter(order_date__gte=params["order_date_from"])
        if params.get("order_date_to"):
            queryset = queryset.filter(order_date__lte=params["order_date_to"])
        if params.get("expected_delivery_from"):
            queryset = queryset.filter(expected_delivery_date__gte=params["expected_delivery_from"])
        if params.get("expected_delivery_to"):
            queryset = queryset.filter(expected_delivery_date__lte=params["expected_delivery_to"])
        return queryset

    def _resolve_lines(self, tenant, raw_lines):
        lines = []
        for raw in raw_lines:
            product, variant = resolve_product_variant(tenant, raw.get("product_id"), raw.get("variant_id"))
            supplier_product = resolve_supplier_product(tenant, raw.get("supplier_product_id"))
            line = dict(raw)
            line.pop("product_id", None)
            line.pop("variant_id", None)
            line.pop("supplier_product_id", None)
            line["product"] = product
            line["variant"] = variant
            line["supplier_product"] = supplier_product
            lines.append(line)
        return lines

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        supplier = resolve_supplier(request.tenant, data.pop("supplier_id"))
        warehouse = resolve_warehouse(request.tenant, data.pop("warehouse_id"))
        lines = self._resolve_lines(request.tenant, data.pop("lines", []))
        purchase_order = create_purchase_order(
            tenant=request.tenant, supplier=supplier, warehouse=warehouse, created_by=request.user, lines=lines, **data
        )
        return Response(PurchaseOrderSerializer(purchase_order, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        purchase_order = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        if "warehouse_id" in data:
            data["warehouse"] = resolve_warehouse(request.tenant, data.pop("warehouse_id"))
        purchase_order = update_purchase_order(purchase_order=purchase_order, **data)
        return Response(PurchaseOrderSerializer(purchase_order, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    @action(detail=True, methods=["post"])
    def submit(self, request, public_id=None):
        po = submit_purchase_order(purchase_order=self.get_object(), submitted_by=request.user)
        return Response(PurchaseOrderSerializer(po, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def approve(self, request, public_id=None):
        po = approve_purchase_order(purchase_order=self.get_object(), approved_by=request.user)
        return Response(PurchaseOrderSerializer(po, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def send(self, request, public_id=None):
        po = send_purchase_order(purchase_order=self.get_object(), sent_by=request.user)
        return Response(PurchaseOrderSerializer(po, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, public_id=None):
        po = cancel_purchase_order(purchase_order=self.get_object(), cancelled_by=request.user)
        return Response(PurchaseOrderSerializer(po, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def close(self, request, public_id=None):
        po = close_purchase_order(purchase_order=self.get_object(), closed_by=request.user)
        return Response(PurchaseOrderSerializer(po, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["get", "post"])
    def lines(self, request, public_id=None):
        purchase_order = self.get_object()
        if request.method == "GET":
            return Response(PurchaseOrderLineSerializer(purchase_order.lines.all(), many=True, context=self.get_serializer_context()).data)

        serializer = PurchaseOrderLineInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        [resolved] = self._resolve_lines(request.tenant, [data])
        line = add_purchase_order_line(purchase_order=purchase_order, **resolved)
        return Response(PurchaseOrderLineSerializer(line, context=self.get_serializer_context()).data, status=201)

    @action(detail=True, methods=["patch", "delete"], url_path="lines/(?P<line_id>[0-9]+)")
    def line_detail(self, request, public_id=None, line_id=None):
        purchase_order = self.get_object()
        line = get_object_or_404(PurchaseOrderLine, pk=line_id, purchase_order=purchase_order)

        if request.method == "DELETE":
            remove_purchase_order_line(line=line)
            return Response(status=204)

        serializer = PurchaseOrderLineUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        line = update_purchase_order_line(line=line, **serializer.validated_data)
        return Response(PurchaseOrderLineSerializer(line, context=self.get_serializer_context()).data)

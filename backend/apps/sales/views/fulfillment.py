"""
    GET/POST         /api/v1/sales-fulfillments/       ?sales_order= ?customer= ?warehouse= ?status= ?search=
    GET/PATCH        /api/v1/sales-fulfillments/{id}/    PATCH only while DRAFT
    POST             /api/v1/sales-fulfillments/{id}/post/
    POST             /api/v1/sales-fulfillments/{id}/cancel/

No DELETE — a fulfillment's lifecycle is exclusively post/cancel (spec
section 51's "do not destructively delete" applied here too, mirroring
Phase 10's GoodsReceiptViewSet exactly).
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

from ..models import SalesFulfillment, SalesOrder, SalesOrderLine
from ..serializers import SalesFulfillmentCreateSerializer, SalesFulfillmentSerializer, SalesFulfillmentUpdateSerializer
from ..services import cancel_sales_fulfillment, create_sales_fulfillment, post_sales_fulfillment, update_sales_fulfillment
from .resolvers import resolve_warehouse


class SalesFulfillmentViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = SalesFulfillment.objects.select_related("sales_order", "sales_order__customer", "warehouse", "fulfilled_by").prefetch_related(
        *piece_prefetch("lines")
    )
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = [
        "fulfillment_number",
        "sales_order__order_number",
        "sales_order__customer_name_snapshot",
        "lines__product__name",
        "lines__product__sku",
    ]
    ordering_fields = ["created_at", "fulfillment_number"]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        if self.action == "create":
            return SalesFulfillmentCreateSerializer
        if self.action == "partial_update":
            return SalesFulfillmentUpdateSerializer
        return SalesFulfillmentSerializer

    def get_permissions(self):
        code = {
            "create": "sales.fulfillment.create",
            "partial_update": "sales.fulfillment.update",
            "post_fulfillment": "sales.fulfillment.post",
            "cancel": "sales.fulfillment.cancel",
        }.get(self.action, "sales.fulfillment.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset().distinct()
        params = self.request.query_params
        if params.get("sales_order"):
            queryset = queryset.filter(sales_order__public_id=params["sales_order"])
        if params.get("customer"):
            queryset = queryset.filter(sales_order__customer__public_id=params["customer"])
        if params.get("warehouse"):
            queryset = queryset.filter(warehouse__public_id=params["warehouse"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("fulfillment_number"):
            queryset = queryset.filter(fulfillment_number__iexact=params["fulfillment_number"])
        return queryset

    def _resolve_sales_order(self, tenant, sales_order_id):
        return get_object_or_404(SalesOrder.objects.for_tenant(tenant), public_id=sales_order_id)

    def _resolve_lines(self, sales_order, raw_lines):
        lines = []
        for raw in raw_lines:
            so_line = SalesOrderLine.objects.filter(pk=raw["sales_order_line_id"], sales_order=sales_order).first()
            if so_line is None:
                raise ValidationError({"sales_order_line_id": "This line does not belong to the given sales order."})
            lines.append({"sales_order_line": so_line, "quantity": raw["quantity"], "notes": raw.get("notes", "")})
        return lines

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        sales_order = self._resolve_sales_order(request.tenant, data.pop("sales_order_id"))
        warehouse_id = data.pop("warehouse_id", None)
        warehouse = resolve_warehouse(request.tenant, warehouse_id) if warehouse_id else None
        lines = self._resolve_lines(sales_order, data.pop("lines"))
        fulfillment = create_sales_fulfillment(
            tenant=request.tenant, sales_order=sales_order, warehouse=warehouse, fulfilled_by=request.user, lines=lines, **data
        )
        return Response(SalesFulfillmentSerializer(fulfillment, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        fulfillment = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        fulfillment = update_sales_fulfillment(fulfillment=fulfillment, **serializer.validated_data)
        return Response(SalesFulfillmentSerializer(fulfillment, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    @action(detail=True, methods=["post"], url_path="post")
    def post_fulfillment(self, request, public_id=None):
        fulfillment = post_sales_fulfillment(fulfillment=self.get_object(), posted_by=request.user)
        return Response(SalesFulfillmentSerializer(fulfillment, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, public_id=None):
        fulfillment = cancel_sales_fulfillment(fulfillment=self.get_object())
        return Response(SalesFulfillmentSerializer(fulfillment, context=self.get_serializer_context()).data)

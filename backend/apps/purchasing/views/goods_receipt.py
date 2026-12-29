"""
    GET/POST         /api/v1/goods-receipts/       ?purchase_order= ?supplier= ?warehouse= ?status= ?search=
                                                     ?receipt_number=
    GET/PATCH        /api/v1/goods-receipts/{id}/    PATCH only while DRAFT
    POST             /api/v1/goods-receipts/{id}/post/
    POST             /api/v1/goods-receipts/{id}/cancel/

No DELETE — a receipt's lifecycle is exclusively post/cancel (spec
section 51's "do not destructively delete" applied here too).
"""

from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.products.piece_fields import piece_prefetch
from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import GoodsReceipt, PurchaseOrderLine
from ..serializers import GoodsReceiptCreateSerializer, GoodsReceiptSerializer, GoodsReceiptUpdateSerializer
from ..services import cancel_goods_receipt, create_goods_receipt, post_goods_receipt, update_goods_receipt
from .resolvers import resolve_warehouse


class GoodsReceiptViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = GoodsReceipt.objects.select_related("purchase_order", "purchase_order__supplier", "warehouse", "received_by").prefetch_related(
        *piece_prefetch("lines")
    )
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = [
        "receipt_number",
        "purchase_order__po_number",
        "supplier_delivery_note",
        "purchase_order__supplier__name",
        "lines__product__name",
        "lines__product__sku",
    ]
    ordering_fields = ["created_at", "receipt_date", "receipt_number"]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        if self.action == "create":
            return GoodsReceiptCreateSerializer
        if self.action == "partial_update":
            return GoodsReceiptUpdateSerializer
        return GoodsReceiptSerializer

    def get_permissions(self):
        code = {
            "create": "purchasing.receipt.create",
            "partial_update": "purchasing.receipt.update",
            "post_receipt": "purchasing.receipt.post",
            "cancel": "purchasing.receipt.cancel",
        }.get(self.action, "purchasing.receipt.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset().distinct()
        params = self.request.query_params
        if params.get("purchase_order"):
            queryset = queryset.filter(purchase_order__public_id=params["purchase_order"])
        if params.get("supplier"):
            queryset = queryset.filter(purchase_order__supplier__public_id=params["supplier"])
        if params.get("warehouse"):
            queryset = queryset.filter(warehouse__public_id=params["warehouse"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("receipt_number"):
            queryset = queryset.filter(receipt_number__iexact=params["receipt_number"])
        if params.get("receipt_date_from"):
            queryset = queryset.filter(receipt_date__gte=params["receipt_date_from"])
        if params.get("receipt_date_to"):
            queryset = queryset.filter(receipt_date__lte=params["receipt_date_to"])
        return queryset

    def _resolve_purchase_order(self, tenant, purchase_order_id):
        from django.shortcuts import get_object_or_404

        from ..models import PurchaseOrder

        return get_object_or_404(PurchaseOrder.objects.for_tenant(tenant), public_id=purchase_order_id)

    def _resolve_lines(self, purchase_order, raw_lines):
        lines = []
        for raw in raw_lines:
            po_line = PurchaseOrderLine.objects.filter(pk=raw["purchase_order_line_id"], purchase_order=purchase_order).first()
            if po_line is None:
                from rest_framework.exceptions import ValidationError

                raise ValidationError({"purchase_order_line_id": "This line does not belong to the given purchase order."})
            lines.append({"purchase_order_line": po_line, "quantity": raw["quantity"], "notes": raw.get("notes", "")})
        return lines

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        purchase_order = self._resolve_purchase_order(request.tenant, data.pop("purchase_order_id"))
        warehouse_id = data.pop("warehouse_id", None)
        warehouse = resolve_warehouse(request.tenant, warehouse_id) if warehouse_id else None
        lines = self._resolve_lines(purchase_order, data.pop("lines"))
        receipt = create_goods_receipt(
            tenant=request.tenant, purchase_order=purchase_order, warehouse=warehouse, received_by=request.user, lines=lines, **data
        )
        return Response(GoodsReceiptSerializer(receipt, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        receipt = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        receipt = update_goods_receipt(receipt=receipt, **serializer.validated_data)
        return Response(GoodsReceiptSerializer(receipt, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    @action(detail=True, methods=["post"], url_path="post")
    def post_receipt(self, request, public_id=None):
        receipt = post_goods_receipt(receipt=self.get_object(), posted_by=request.user)
        return Response(GoodsReceiptSerializer(receipt, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, public_id=None):
        receipt = cancel_goods_receipt(receipt=self.get_object())
        return Response(GoodsReceiptSerializer(receipt, context=self.get_serializer_context()).data)

"""
    GET/POST         /api/v1/supplier-products/     ?supplier= ?product= ?variant= ?is_preferred= ?is_active= ?search= ?ordering=
    GET/PATCH/DELETE /api/v1/supplier-products/{id}/  DELETE deactivates, never a hard delete (spec section 39)

`product`/`variant` on create are fixed at creation and never
reassignable via PATCH — matching ProductVariant's own `product` field
convention (Phase 07) — only supplier_sku, cost, MOQ, order_multiple,
lead_time, is_preferred, is_active, notes may change after creation.
"""

from rest_framework import filters, mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.products.piece_fields import piece_prefetch
from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import SupplierProduct
from ..serializers import SupplierProductCreateSerializer, SupplierProductSerializer, SupplierProductUpdateSerializer
from ..services import SupplierProductService
from .resolvers import resolve_product_variant, resolve_supplier


class SupplierProductViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = SupplierProduct.objects.select_related("supplier", "product", "variant", "tenant").prefetch_related(*piece_prefetch(""))
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["supplier_sku", "supplier_barcode", "product__name", "product__sku", "variant__sku", "supplier__name"]
    ordering_fields = ["created_at", "lead_time_days", "unit_cost"]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        if self.action == "create":
            return SupplierProductCreateSerializer
        if self.action in ("update", "partial_update"):
            return SupplierProductUpdateSerializer
        return SupplierProductSerializer

    def get_permissions(self):
        code = {
            "create": "suppliers.product.create",
            "update": "suppliers.product.update",
            "partial_update": "suppliers.product.update",
            "destroy": "suppliers.product.delete",
        }.get(self.action, "suppliers.product.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("supplier"):
            queryset = queryset.filter(supplier__public_id=params["supplier"])
        if params.get("product"):
            queryset = queryset.filter(product__public_id=params["product"])
        if params.get("variant"):
            queryset = queryset.filter(variant__public_id=params["variant"])
        if params.get("is_preferred") is not None:
            queryset = queryset.filter(is_preferred=params["is_preferred"].lower() in ("true", "1", "yes"))
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        supplier = resolve_supplier(request.tenant, data.pop("supplier_id"))
        product, variant = resolve_product_variant(request.tenant, data.pop("product_id", None), data.pop("variant_id", None))

        supplier_product = SupplierProductService.create_supplier_product(
            tenant=request.tenant, supplier=supplier, product=product, variant=variant, **data
        )
        return Response(SupplierProductSerializer(supplier_product, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        supplier_product = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        supplier_product = SupplierProductService.update_supplier_product(
            supplier_product=supplier_product, **serializer.validated_data
        )
        return Response(SupplierProductSerializer(supplier_product, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        SupplierProductService.deactivate_supplier_product(supplier_product=self.get_object())
        return Response(status=204)

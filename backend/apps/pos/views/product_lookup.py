"""
    GET /api/v1/pos/products/search/?q=...&warehouse_id=...
    GET /api/v1/pos/products/barcode/{barcode}/?warehouse_id=...

Plain APIViews, not a ModelViewSet — this is a read-only lookup over
Phase 06/07's own Product/ProductVariant, not a POS-owned resource
(mirrors apps.inventory's opening-stock/receive/adjust and
apps.customers's duplicate-check pattern exactly).
"""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext

from ..serializers import POSProductLookupSerializer, POSProductSearchQuerySerializer
from ..services import lookup_product_by_barcode, search_pos_products
from .resolvers import resolve_warehouse


class POSProductSearchView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext, HasRBACPermission("pos.sale.view")]

    def get(self, request):
        serializer = POSProductSearchQuerySerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        warehouse = resolve_warehouse(request.tenant, data["warehouse_id"]) if data.get("warehouse_id") else None
        results = search_pos_products(tenant=request.tenant, query=data["q"], warehouse=warehouse)
        # Deliberately NOT the key "results" — SuccessEnvelopeMixin
        # treats any payload containing that key as an already-paginated
        # response and skips the {"success", "data"} envelope entirely
        # (see that mixin's own docstring). This is a plain list, not a
        # paginated one, so it needs the normal envelope.
        return Response({"products": POSProductLookupSerializer(results, many=True).data})


class POSProductBarcodeView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext, HasRBACPermission("pos.sale.view")]

    def get(self, request, barcode):
        warehouse_id = request.query_params.get("warehouse_id")
        warehouse = resolve_warehouse(request.tenant, warehouse_id) if warehouse_id else None
        result = lookup_product_by_barcode(tenant=request.tenant, barcode=barcode, warehouse=warehouse)
        if result is None:
            from rest_framework.exceptions import NotFound

            raise NotFound("No active product or variant matches this barcode.")
        return Response(POSProductLookupSerializer(result).data)

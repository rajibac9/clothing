"""
    POST /api/v1/inventory/opening-stock/
    POST /api/v1/inventory/receive/
    POST /api/v1/inventory/adjust/

Command-style endpoints — each drives exactly one service function and
returns the resulting movement + balance. None of these is a
ModelViewSet CRUD action because none of them lets the client set a
balance value directly (Phase 08 spec section 41); every quantity change
here goes through apps.inventory.services.stock.
"""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext

from ..serializers import AdjustStockSerializer, InventoryBalanceSerializer, OpeningStockSerializer, ReceiveStockSerializer, StockMovementSerializer
from ..services import adjust_stock, create_opening_stock, receive_stock
from .resolvers import resolve_product_variant, resolve_warehouse


class _BaseStockCommandView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext]
    serializer_class = None
    permission_code = None
    service_fn = staticmethod(lambda **kwargs: None)

    def get_permissions(self):
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(self.permission_code)()]

    def _resolve(self, request, data):
        product, variant = resolve_product_variant(request.tenant, data.get("product_id"), data.get("variant_id"))
        warehouse = resolve_warehouse(request.tenant, data["warehouse_id"])
        return warehouse, product, variant

    def post(self, request):
        serializer = self.serializer_class(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        warehouse, product, variant = self._resolve(request, data)
        data.pop("warehouse_id")
        data.pop("product_id", None)
        data.pop("variant_id", None)
        movement, balance = self.service_fn(
            warehouse=warehouse, product=product, variant=variant, performed_by=request.user, **data
        )
        return Response(
            {
                "movement": StockMovementSerializer(movement).data,
                "balance": InventoryBalanceSerializer(balance).data,
            },
            status=201,
        )


class OpeningStockView(_BaseStockCommandView):
    serializer_class = OpeningStockSerializer
    permission_code = "inventory.stock.open"
    service_fn = staticmethod(create_opening_stock)


class ReceiveStockView(_BaseStockCommandView):
    serializer_class = ReceiveStockSerializer
    permission_code = "inventory.stock.receive"
    service_fn = staticmethod(receive_stock)


class AdjustStockView(_BaseStockCommandView):
    serializer_class = AdjustStockSerializer
    permission_code = "inventory.stock.adjust"
    service_fn = staticmethod(adjust_stock)

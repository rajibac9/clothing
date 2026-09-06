"""
    GET/POST /api/v1/inventory/reservations/
    GET      /api/v1/inventory/reservations/{id}/
    POST     /api/v1/inventory/reservations/{id}/release/

No update/delete — a reservation is either ACTIVE or RELEASED via the
dedicated action; there is no in-place edit of its quantity/item (spec
section 22: "Release must be tied to a valid reservation/reference").
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import StockReservation
from ..serializers import StockReservationCreateSerializer, StockReservationSerializer
from ..services import release_reservation, reserve_stock
from .resolvers import resolve_product_variant, resolve_warehouse


class StockReservationViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = StockReservation.objects.select_related("warehouse", "item__product", "item__variant", "reserved_by", "released_by")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return StockReservationCreateSerializer
        return StockReservationSerializer

    def get_permissions(self):
        code = {
            "create": "inventory.stock.reserve",
            "release": "inventory.stock.release",
        }.get(self.action, "inventory.stock.view")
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
        product, variant = resolve_product_variant(request.tenant, data.pop("product_id", None), data.pop("variant_id", None))
        reservation = reserve_stock(
            tenant=request.tenant, warehouse=warehouse, product=product, variant=variant, reserved_by=request.user, **data
        )
        return Response(StockReservationSerializer(reservation).data, status=201)

    @action(detail=True, methods=["post"])
    def release(self, request, public_id=None):
        reservation = release_reservation(reservation=self.get_object(), released_by=request.user)
        return Response(StockReservationSerializer(reservation).data)

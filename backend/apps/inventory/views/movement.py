"""
    GET /api/v1/inventory/movements/       ?warehouse= ?product= ?variant= ?sku= ?movement_type=
                                            ?date_from= ?date_to= ?search= ?ordering=
    GET /api/v1/inventory/movements/{id}/

Read-only, always — a StockMovement is immutable at the model layer too
(see models/movement.py); there is no create/update/delete action here
by design (spec section 9).
"""

from rest_framework import filters, mixins, viewsets
from rest_framework.permissions import IsAuthenticated

from common.mixins import SuccessEnvelopeMixin

from apps.products.piece_fields import piece_prefetch
from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import StockMovement
from ..serializers import StockMovementSerializer


class StockMovementViewSet(
    TenantScopedQuerySetMixin, SuccessEnvelopeMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    queryset = StockMovement.objects.select_related(
        "warehouse", "item", "item__product", "item__variant", "unit", "performed_by"
    ).prefetch_related(*piece_prefetch("item"))
    serializer_class = StockMovementSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["item__product__name", "item__product__sku", "item__variant__sku", "reference_id"]
    ordering_fields = ["occurred_at", "created_at"]
    ordering = ["-occurred_at", "-id"]

    def get_permissions(self):
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission("inventory.stock.view")()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("warehouse"):
            queryset = queryset.filter(warehouse__public_id=params["warehouse"])
        if params.get("product"):
            queryset = queryset.filter(item__product__public_id=params["product"])
        if params.get("variant"):
            queryset = queryset.filter(item__variant__public_id=params["variant"])
        if params.get("sku"):
            queryset = queryset.filter(item__product__sku__iexact=params["sku"]) | queryset.filter(
                item__variant__sku__iexact=params["sku"]
            )
        if params.get("movement_type"):
            queryset = queryset.filter(movement_type=params["movement_type"])
        if params.get("reference_type"):
            queryset = queryset.filter(reference_type=params["reference_type"])
        if params.get("date_from"):
            queryset = queryset.filter(occurred_at__gte=params["date_from"])
        if params.get("date_to"):
            queryset = queryset.filter(occurred_at__lte=params["date_to"])
        return queryset

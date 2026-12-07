"""
    GET /api/v1/inventory/                  ?warehouse= ?branch= ?product= ?variant= ?sku= ?barcode=
                                             ?category= ?brand= ?is_active= ?low_stock=true ?search= ?ordering=
    GET /api/v1/inventory/{id}/
    PATCH /api/v1/inventory/{id}/settings/  reorder_level / reorder_quantity / allow_negative_stock only
    GET /api/v1/inventory/low-stock/        same filters, pre-filtered to is_low_stock

Read-only for on_hand/reserved quantity end to end (Phase 08 spec
section 41) — the only writable action is `settings`, and even that
never touches a quantity field (see InventoryBalanceSettingsSerializer).
"""

from django.db.models import Q
from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import InventoryBalance
from ..selectors import low_stock_balances
from ..serializers import InventoryBalanceSerializer, InventoryBalanceSettingsSerializer


class InventoryBalanceViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = (
        InventoryBalance.objects.select_related(
            "warehouse",
            "warehouse__branch",
            "item",
            "item__product",
            "item__product__category",
            "item__product__brand",
            "item__variant",
            "item__product__unit",
        )
        .prefetch_related(
            "item__variant__attribute_values__attribute",
            "item__variant__attribute_values__option",
        )
        .all()
    )
    serializer_class = InventoryBalanceSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "patch", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["item__product__name", "item__product__sku", "item__product__barcode", "item__variant__sku", "item__variant__barcode"]
    ordering_fields = ["on_hand_quantity", "reserved_quantity", "reorder_level", "created_at"]
    ordering = ["-created_at"]

    def get_permissions(self):
        code = "inventory.settings.manage" if self.action == "update_settings" else "inventory.stock.view"
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("warehouse"):
            queryset = queryset.filter(warehouse__public_id=params["warehouse"])
        if params.get("branch"):
            queryset = queryset.filter(warehouse__branch__public_id=params["branch"])
        if params.get("product"):
            queryset = queryset.filter(item__product__public_id=params["product"])
        if params.get("variant"):
            queryset = queryset.filter(item__variant__public_id=params["variant"])
        if params.get("sku"):
            queryset = queryset.filter(Q(item__product__sku__iexact=params["sku"]) | Q(item__variant__sku__iexact=params["sku"]))
        if params.get("barcode"):
            queryset = queryset.filter(Q(item__product__barcode=params["barcode"]) | Q(item__variant__barcode=params["barcode"]))
        if params.get("category"):
            queryset = queryset.filter(item__product__category__public_id=params["category"])
        if params.get("brand"):
            queryset = queryset.filter(item__product__brand__public_id=params["brand"])
        if params.get("size"):
            size_val = params["size"]
            queryset = queryset.filter(
                item__variant__attribute_values__attribute__code__iexact="size",
            ).filter(
                Q(item__variant__attribute_values__option__code__iexact=size_val)
                | Q(item__variant__attribute_values__option__value__iexact=size_val)
            )
        if params.get("color"):
            color_val = params["color"]
            queryset = queryset.filter(
                item__variant__attribute_values__attribute__code__in=["color", "colour"],
            ).filter(
                Q(item__variant__attribute_values__option__code__iexact=color_val)
                | Q(item__variant__attribute_values__option__value__iexact=color_val)
            )
        if params.get("attribute_option"):
            queryset = queryset.filter(
                item__variant__attribute_values__option__public_id=params["attribute_option"]
            )
        if params.get("has_variant") is not None:
            has_var = params["has_variant"].lower() in ("true", "1", "yes")
            queryset = queryset.filter(item__variant__isnull=not has_var)
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        if params.get("low_stock", "").lower() in ("true", "1", "yes"):
            queryset = queryset.filter(pk__in=low_stock_balances(self.request.tenant).values("pk"))
        return queryset.distinct()

    @action(detail=True, methods=["patch"], url_path="settings")
    def update_settings(self, request, public_id=None):
        # NOT named `settings` — that would shadow DRF's own
        # APIView.settings property (the api_settings singleton every
        # request's exception handling relies on) with this bound
        # method, breaking every request through this ViewSet in a
        # confusing way ('function' object has no attribute
        # 'EXCEPTION_HANDLER'). url_path keeps the URL itself at
        # .../settings/ regardless of the Python method's name.
        balance = self.get_object()
        serializer = InventoryBalanceSettingsSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        for field, value in serializer.validated_data.items():
            setattr(balance, field, value)
        balance.full_clean()
        balance.save()
        return Response(InventoryBalanceSerializer(balance).data)

    @action(detail=False, methods=["get"], url_path="low-stock")
    def low_stock(self, request):
        queryset = self.filter_queryset(self.get_queryset()).filter(pk__in=low_stock_balances(request.tenant).values("pk"))
        page = self.paginate_queryset(queryset)
        serializer = self.get_serializer(page if page is not None else queryset, many=True)
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)

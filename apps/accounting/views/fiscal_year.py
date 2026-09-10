"""
    GET/POST  /api/v1/accounting/fiscal-years/          ?status= ?is_current=
    GET/PATCH /api/v1/accounting/fiscal-years/{id}/
    POST      /api/v1/accounting/fiscal-years/{id}/close/

Periods are auto-generated with their fiscal year (see
services/fiscal_years.py's own docstring) — no POST here.
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import FiscalYear
from ..resolvers import resolve_business
from ..serializers import FiscalYearCreateSerializer, FiscalYearSerializer, FiscalYearUpdateSerializer
from ..services import close_fiscal_year, create_fiscal_year, update_fiscal_year


class FiscalYearViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = FiscalYear.objects.prefetch_related("periods")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return FiscalYearCreateSerializer
        if self.action in ("update", "partial_update"):
            return FiscalYearUpdateSerializer
        return FiscalYearSerializer

    def get_permissions(self):
        code = {
            "create": "accounting.fiscal_year.create",
            "update": "accounting.fiscal_year.update",
            "partial_update": "accounting.fiscal_year.update",
            "close": "accounting.fiscal_year.close",
        }.get(self.action, "accounting.fiscal_year.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("is_current") is not None:
            queryset = queryset.filter(is_current=params["is_current"].lower() in ("true", "1", "yes"))
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        business = resolve_business(request.tenant)
        fiscal_year = create_fiscal_year(tenant=request.tenant, business=business, **serializer.validated_data)
        return Response(FiscalYearSerializer(fiscal_year).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        fiscal_year = update_fiscal_year(fiscal_year=self.get_object(), **serializer.validated_data)
        return Response(FiscalYearSerializer(fiscal_year).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    @action(detail=True, methods=["post"])
    def close(self, request, public_id=None):
        fiscal_year = close_fiscal_year(fiscal_year=self.get_object(), closed_by=request.user)
        return Response(FiscalYearSerializer(fiscal_year).data)

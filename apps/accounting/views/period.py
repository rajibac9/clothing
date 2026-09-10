"""
    GET       /api/v1/accounting/periods/          ?fiscal_year= ?status=
    GET       /api/v1/accounting/periods/{id}/
    POST      /api/v1/accounting/periods/{id}/open/
    POST      /api/v1/accounting/periods/{id}/close/

`{id}` is a plain integer (nested-resource convention) — a period never
exists independently of its fiscal year, same class of record as
`.../lines/{line_id}/` elsewhere in this project.
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import AccountingPeriod
from ..serializers import AccountingPeriodSerializer
from ..services import close_period, open_period


class AccountingPeriodViewSet(
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = AccountingPeriod.objects.select_related("fiscal_year")
    serializer_class = AccountingPeriodSerializer
    http_method_names = ["get", "post", "head", "options"]

    def get_permissions(self):
        code = {"open": "accounting.period.open", "close": "accounting.period.close"}.get(self.action, "accounting.period.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset().filter(fiscal_year__business__tenant=self.request.tenant)
        params = self.request.query_params
        if params.get("fiscal_year"):
            queryset = queryset.filter(fiscal_year__public_id=params["fiscal_year"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        return queryset

    @action(detail=True, methods=["post"])
    def open(self, request, pk=None):
        period = open_period(period=self.get_object(), actor=request.user)
        return Response(AccountingPeriodSerializer(period).data)

    @action(detail=True, methods=["post"])
    def close(self, request, pk=None):
        period = close_period(period=self.get_object(), closed_by=request.user)
        return Response(AccountingPeriodSerializer(period).data)

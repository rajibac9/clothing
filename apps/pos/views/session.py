"""
    GET              /api/v1/pos/sessions/            ?register= ?cashier= ?status=
    POST             /api/v1/pos/sessions/open/
    GET              /api/v1/pos/sessions/{id}/
    POST             /api/v1/pos/sessions/{id}/close/
    GET              /api/v1/pos/sessions/{id}/summary/
    GET              /api/v1/pos/sessions/{id}/cash-movements/
    POST             /api/v1/pos/sessions/{id}/cash-in/
    POST             /api/v1/pos/sessions/{id}/cash-out/

No generic POST/PATCH/DELETE on this ViewSet — a session is never
"created" through a plain create call (spec section 7 requires
register/cashier/opening-cash validation `open_session()` alone
performs) and never edited once opened; `open`/`close` are the only two
lifecycle actions.
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..serializers import (
    CashMovementInputSerializer,
    CashMovementSerializer,
    POSSessionCloseSerializer,
    POSSessionOpenSerializer,
    POSSessionSerializer,
    POSSessionSummarySerializer,
)
from ..services import calculate_session_summary, close_session, open_session, record_cash_in, record_cash_out
from ..models import POSSession
from .resolvers import resolve_register


class POSSessionViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = POSSession.objects.select_related("register", "cashier", "closed_by")
    serializer_class = POSSessionSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "head", "options"]

    def get_permissions(self):
        code = {
            "open": "pos.session.open",
            "close": "pos.session.close",
            "cash_in": "pos.cash.in",
            "cash_out": "pos.cash.out",
        }.get(self.action, "pos.session.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("register"):
            queryset = queryset.filter(register__public_id=params["register"])
        if params.get("cashier"):
            queryset = queryset.filter(cashier__public_id=params["cashier"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        return queryset.order_by("-opened_at")

    @action(detail=False, methods=["post"])
    def open(self, request):
        serializer = POSSessionOpenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        register = resolve_register(request.tenant, data.pop("register_id"))
        session = open_session(tenant=request.tenant, register=register, cashier=request.user, **data)
        return Response(POSSessionSerializer(session).data, status=201)

    @action(detail=True, methods=["post"])
    def close(self, request, public_id=None):
        serializer = POSSessionCloseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        session = close_session(session=self.get_object(), closed_by=request.user, **serializer.validated_data)
        return Response(POSSessionSerializer(session).data)

    @action(detail=True, methods=["get"])
    def summary(self, request, public_id=None):
        summary = calculate_session_summary(session=self.get_object())
        return Response(POSSessionSummarySerializer(summary).data)

    @action(detail=True, methods=["get"], url_path="cash-movements")
    def cash_movements(self, request, public_id=None):
        session = self.get_object()
        queryset = session.cash_movements.all()
        page = self.paginate_queryset(queryset)
        return self.get_paginated_response(CashMovementSerializer(page, many=True).data)

    @action(detail=True, methods=["post"], url_path="cash-in")
    def cash_in(self, request, public_id=None):
        serializer = CashMovementInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        movement = record_cash_in(session=self.get_object(), created_by=request.user, **serializer.validated_data)
        return Response(CashMovementSerializer(movement).data, status=201)

    @action(detail=True, methods=["post"], url_path="cash-out")
    def cash_out(self, request, public_id=None):
        serializer = CashMovementInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        movement = record_cash_out(session=self.get_object(), created_by=request.user, **serializer.validated_data)
        return Response(CashMovementSerializer(movement).data, status=201)

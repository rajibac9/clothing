"""
    GET/POST         /api/v1/loyalty/accounts/            ?customer= ?program= ?tier= ?status= ?search=
    GET/PATCH        /api/v1/loyalty/accounts/{id}/        PATCH accepts no fields — see module docstring
    POST             /api/v1/loyalty/accounts/{id}/suspend/
    POST             /api/v1/loyalty/accounts/{id}/activate/
    POST             /api/v1/loyalty/accounts/{id}/close/
    GET              /api/v1/loyalty/accounts/{id}/transactions/
    POST             /api/v1/loyalty/accounts/{id}/adjust/
    POST             /api/v1/loyalty/accounts/{id}/redeem/

NO SAFE PATCH FIELD EXISTS (spec section 18 — "do not allow direct
balance mutation through PATCH"): `customer`/`program` are immutable
once an account is created, and every OTHER field
(`status`/`current_tier`/`points_balance`/lifetime totals) only ever
changes through its own dedicated, permission-gated, audited action
below. `partial_update` therefore accepts zero fields and is a
documented no-op — kept only for the endpoint SHAPE spec section 52
lists, not because there is anything left to safely mutate through it.
"""

from rest_framework import filters, mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.engine import has_permission
from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.exceptions.exceptions import ApplicationError
from common.mixins import SuccessEnvelopeMixin

from ..models import LoyaltyAccount
from ..resolvers import resolve_business, resolve_customer, resolve_program
from ..serializers import (
    AdjustPointsSerializer,
    EnrollCustomerSerializer,
    LoyaltyAccountSerializer,
    LoyaltyPointTransactionSerializer,
    RedeemPointsSerializer,
)
from ..services import (
    adjust_points,
    close_loyalty_account,
    enroll_customer,
    reactivate_loyalty_account,
    redeem_points,
    suspend_loyalty_account,
)
from .earning_helpers import qualifying_spend_for_order, resolve_owned_sales_order


class _NoOpUpdateSerializer(serializers.Serializer):
    pass


class LoyaltyAccountViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = LoyaltyAccount.objects.select_related("business", "customer", "program", "current_tier")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "head", "options"]

    filter_backends = [filters.SearchFilter]
    search_fields = ["account_number", "customer__first_name", "customer__last_name", "customer__company_name"]

    def get_serializer_class(self):
        if self.action == "create":
            return EnrollCustomerSerializer
        if self.action == "partial_update":
            return _NoOpUpdateSerializer
        return LoyaltyAccountSerializer

    def get_permissions(self):
        code = {
            "create": "loyalty.account.create",
            "partial_update": "loyalty.account.update",
            "suspend": "loyalty.account.suspend",
            "activate": "loyalty.account.activate",
            "close": "loyalty.account.close",
            "adjust": "loyalty.account.adjust",
            "redeem": "loyalty.account.redeem",
            "transactions": "loyalty.transaction.view",
        }.get(self.action, "loyalty.account.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("customer"):
            queryset = queryset.filter(customer__public_id=params["customer"])
        if params.get("program"):
            queryset = queryset.filter(program__public_id=params["program"])
        if params.get("tier"):
            queryset = queryset.filter(current_tier__public_id=params["tier"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        business = resolve_business(request.tenant)
        customer_id = request.data.get("customer_id")
        customer = resolve_customer(request.tenant, customer_id)
        if customer is None:
            raise ApplicationError("customer_id is required to enroll a loyalty account.")
        program = resolve_program(request.tenant, serializer.validated_data["program_id"])
        account = enroll_customer(tenant=request.tenant, business=business, customer=customer, program=program, created_by=request.user)
        return Response(LoyaltyAccountSerializer(account, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        account = self.get_object()
        return Response(LoyaltyAccountSerializer(account, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    @action(detail=True, methods=["post"])
    def suspend(self, request, public_id=None):
        account = suspend_loyalty_account(account=self.get_object(), actor=request.user)
        return Response(LoyaltyAccountSerializer(account, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        account = reactivate_loyalty_account(account=self.get_object(), actor=request.user)
        return Response(LoyaltyAccountSerializer(account, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def close(self, request, public_id=None):
        account = close_loyalty_account(account=self.get_object(), actor=request.user)
        return Response(LoyaltyAccountSerializer(account, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["get"])
    def transactions(self, request, public_id=None):
        account = self.get_object()
        page = self.paginate_queryset(account.transactions.all())
        return self.get_paginated_response(LoyaltyPointTransactionSerializer(page, many=True).data)

    @action(detail=True, methods=["post"])
    def adjust(self, request, public_id=None):
        serializer = AdjustPointsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        txn = adjust_points(account=self.get_object(), actor=request.user, **serializer.validated_data)
        return Response(LoyaltyPointTransactionSerializer(txn).data, status=201)

    @action(detail=True, methods=["post"])
    def redeem(self, request, public_id=None):
        serializer = RedeemPointsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        account = self.get_object()

        override = data["override"]
        if override and not has_permission(request.user, request.tenant, "loyalty.account.override"):
            override = False

        sales_order = resolve_owned_sales_order(request.tenant, account.customer_id, data.get("sales_order_id"))
        qualifying_spend = qualifying_spend_for_order(sales_order) if sales_order is not None else None

        txn, redemption_value = redeem_points(
            account=account, program=account.program, points=data["points"], sales_order=sales_order,
            order_qualifying_spend=None if override else qualifying_spend, actor=request.user,
        )
        return Response(
            {"transaction": LoyaltyPointTransactionSerializer(txn).data, "redemption_value": str(redemption_value)}, status=201
        )

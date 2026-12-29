"""
The riders' cash (services/cash.py). For platform admins:

    GET    /api/v1/courier-statements/               newest first
    GET    /api/v1/courier-statements/<id>/          with its lines
    POST   /api/v1/courier-statements/
    GET    /api/v1/courier-statements/parcels/?courier=<code>   &on_the_way=true for those not delivered yet
    GET    /api/v1/courier-payouts/                  what the shops were paid
    POST   /api/v1/courier-payouts/
    GET    /api/v1/courier-payouts/due/              what each shop is owed

For a shop's own staff:

    GET    /api/v1/courier-cash/                     where its money is
    GET    /api/v1/courier-cash/parcels/             delivered, not paid by the courier yet
    GET    /api/v1/courier-cash/lines/               settled parcels, and the payout they were in
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin
from common.permissions import IsSuperAdmin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext

from .cash_serializers import (
    CashParcelSerializer,
    LineSerializer,
    NewStatementSerializer,
    ParcelFilterSerializer,
    PayoutSerializer,
    PayShopSerializer,
    StatementDetailSerializer,
    StatementSerializer,
)
from .models import CourierStatement, Shipment, ShopPayout, StatementLine
from .services import cash

MAX_PARCELS = 1000
LINES = StatementLine.objects.select_related("shipment__sales_order", "statement", "payout", "tenant")


class StatementViewSet(SuccessEnvelopeMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAuthenticated, IsSuperAdmin]
    queryset = CourierStatement.objects.all()
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"

    def get_serializer_class(self):
        return StatementDetailSerializer if self.action == "retrieve" else StatementSerializer

    def create(self, request):
        serializer = NewStatementSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        statement = cash.enter_statement(actor=request.user, **serializer.validated_data)
        return Response(StatementDetailSerializer(statement).data, status=201)

    @action(detail=False, methods=["get"])
    def parcels(self, request):
        wanted = ParcelFilterSerializer(data=request.query_params)
        wanted.is_valid(raise_exception=True)
        rows = list(cash.parcels_of(wanted.validated_data["courier"], on_the_way=wanted.validated_data["on_the_way"])[: MAX_PARCELS + 1])
        return Response({"parcels": CashParcelSerializer(rows[:MAX_PARCELS], many=True).data, "more": len(rows) > MAX_PARCELS})


class PayoutViewSet(SuccessEnvelopeMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAuthenticated, IsSuperAdmin]
    queryset = ShopPayout.objects.select_related("tenant")
    serializer_class = PayoutSerializer

    def create(self, request):
        serializer = PayShopSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(PayoutSerializer(cash.pay_shop(actor=request.user, **serializer.validated_data)).data, status=201)

    @action(detail=False, methods=["get"])
    def due(self, request):
        rows = [
            {
                "shop": row["tenant__public_id"], "shop_name": row["tenant__name"], "parcels": row["parcels"], "since": row["since"],
                "received": str(row["received"]), "fees": str(row["fees"]), "amount": str(row["received"] - row["fees"]),
            }  # fmt: skip
            for row in cash.shops_to_pay()
        ]
        return Response({"shops": rows})


class ShopCashViewSet(SuccessEnvelopeMixin, viewsets.GenericViewSet):
    serializer_class = LineSerializer

    def get_permissions(self):
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission("payments.payment.view")()]

    def list(self, request):
        sums = cash.shop_summary(request.tenant)
        payouts = ShopPayout.objects.filter(tenant=request.tenant).select_related("tenant")[:12]
        sums = {name: {**row, "amount": str(row["amount"])} for name, row in sums.items()}
        return Response({**sums, "payouts": PayoutSerializer(payouts, many=True).data})

    @action(detail=False, methods=["get"])
    def parcels(self, request):
        rows = Shipment.objects.filter(cash.CASH_LEFT, tenant=request.tenant).select_related("sales_order", "tenant").order_by("delivered_at", "pk")
        return self.get_paginated_response(CashParcelSerializer(self.paginate_queryset(rows), many=True).data)

    @action(detail=False, methods=["get"])
    def lines(self, request):
        rows = LINES.filter(tenant=request.tenant).order_by("-pk")
        return self.get_paginated_response(LineSerializer(self.paginate_queryset(rows), many=True).data)

"""
    GET/POST /api/v1/payments/                  ?sales_order=    POST lazily get-or-creates (spec section 5)
    GET      /api/v1/payments/{id}/                              includes full transaction history
    POST     /api/v1/payments/{id}/process/                      records+settles one PAYMENT transaction
    POST     /api/v1/payments/{id}/cancel/                       only while amount_paid is still 0
    POST     /api/v1/payments/{id}/refund/                       records+settles one REFUND transaction
    GET      /api/v1/payments/{id}/transactions/                 this Payment's own transaction ledger

No PATCH/DELETE — a `Payment` aggregate is never edited directly, only
ever moved forward through `process`/`cancel`/`refund` (Development
Rule 38's two-mechanism pattern: these actions are the only user-facing
transitions; `status` itself is exclusively system-computed by
`_refresh_payment_aggregate()`, never settable through this API).
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import Payment
from ..resolvers import resolve_payment_method, resolve_provider, resolve_transaction, resolve_sales_order
from ..serializers import (
    CreateRefundSerializer,
    PaymentCreateSerializer,
    PaymentSerializer,
    PaymentTransactionSerializer,
    PaymentWithTransactionsSerializer,
    ProcessPaymentSerializer,
)
from ..services import cancel_payment, create_refund, get_or_create_payment, process_payment, process_refund


class PaymentViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Payment.objects.select_related("sales_order", "created_by").prefetch_related("transactions")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return PaymentCreateSerializer
        if self.action == "retrieve":
            return PaymentWithTransactionsSerializer
        return PaymentSerializer

    def get_permissions(self):
        code = {
            "create": "payments.payment.create",
            "process": "payments.payment.process",
            "cancel": "payments.payment.cancel",
            # Settling money back to a customer is the sensitive step, so
            # this single-call create+settle flow is gated on APPROVE, not
            # CREATE — `payments.refund.create`/`.process` stay granted in
            # the RBAC catalog for a future two-step (request, then
            # separately approve/settle) workflow, e.g. a Phase 15
            # return-triggered refund request — without being wired to a
            # distinct endpoint yet, mirroring the project's established
            # "defined for schema completeness, reachable via a future
            # phase" pattern (see PaymentStatus.OVERPAID).
            "refund": "payments.refund.approve",
        }.get(self.action, "payments.payment.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("sales_order"):
            queryset = queryset.filter(sales_order__public_id=params["sales_order"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        return queryset.order_by("-created_at")

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        sales_order = resolve_sales_order(request.tenant, serializer.validated_data["sales_order_id"])
        payment = get_or_create_payment(tenant=request.tenant, sales_order=sales_order, created_by=request.user)
        return Response(PaymentWithTransactionsSerializer(payment).data, status=201)

    @action(detail=True, methods=["post"])
    def process(self, request, public_id=None):
        serializer = ProcessPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        payment_method = resolve_payment_method(request.tenant, data.pop("payment_method_id"))
        provider = resolve_provider(request.tenant, data.pop("provider_id", None))
        txn = process_payment(payment=self.get_object(), payment_method=payment_method, provider=provider, created_by=request.user, **data)
        return Response(PaymentTransactionSerializer(txn).data, status=201)

    @action(detail=True, methods=["post"])
    def cancel(self, request, public_id=None):
        payment = cancel_payment(payment=self.get_object())
        return Response(PaymentSerializer(payment).data)

    @action(detail=True, methods=["post"])
    def refund(self, request, public_id=None):
        payment = self.get_object()
        serializer = CreateRefundSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        original_transaction = resolve_transaction(request.tenant, data.pop("transaction_id"))
        refund_txn = create_refund(original_transaction=original_transaction, created_by=request.user, **data)
        refund_txn = process_refund(refund_transaction=refund_txn)
        return Response(PaymentTransactionSerializer(refund_txn).data, status=201)

    @action(detail=True, methods=["get"])
    def transactions(self, request, public_id=None):
        queryset = self.get_object().transactions.all().order_by("-initiated_at")
        page = self.paginate_queryset(queryset)
        return self.get_paginated_response(PaymentTransactionSerializer(page, many=True).data)

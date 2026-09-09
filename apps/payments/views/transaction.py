"""
    GET /api/v1/payments/transactions/          ?payment= ?status= ?transaction_type=
    GET /api/v1/payments/transactions/{id}/

Read-only — a `PaymentTransaction` is never created or mutated directly
through this endpoint; every write happens through `PaymentViewSet`'s
`process`/`refund` actions, which call the service layer that alone
knows how to build one correctly (numbering, cash tendered/change,
provider round-trip, the immutable-once-terminal `save()` guard).
"""

from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import PaymentTransaction
from ..serializers import PaymentTransactionSerializer


class PaymentTransactionViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = PaymentTransaction.objects.select_related("payment", "payment_method", "provider", "refund_of", "created_by")
    serializer_class = PaymentTransactionSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "head", "options"]

    def get_permissions(self):
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission("payments.transaction.view")()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("payment"):
            queryset = queryset.filter(payment__public_id=params["payment"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("transaction_type"):
            queryset = queryset.filter(transaction_type=params["transaction_type"])
        return queryset.order_by("-initiated_at")

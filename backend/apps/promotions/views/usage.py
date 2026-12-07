"""
    GET /api/v1/promotion-usages/     ?promotion= ?customer= ?sales_order=

Read-only (spec section 65 — "usage records should generally be
read-only"); the only writer is `services/usage.py`, invoked from
`signals.py`.
"""

from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import PromotionUsage
from ..serializers import PromotionUsageSerializer


class PromotionUsageViewSet(TenantScopedQuerySetMixin, SuccessEnvelopeMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    queryset = PromotionUsage.objects.select_related("promotion", "coupon", "customer", "sales_order")
    serializer_class = PromotionUsageSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "head", "options"]
    permission_classes = [IsAuthenticated, HasTenantContext, HasRBACPermission("promotions.usage.view")]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("promotion"):
            queryset = queryset.filter(promotion__public_id=params["promotion"])
        if params.get("customer"):
            queryset = queryset.filter(customer__public_id=params["customer"])
        if params.get("sales_order"):
            queryset = queryset.filter(sales_order__public_id=params["sales_order"])
        return queryset

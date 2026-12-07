"""
    GET/POST         /api/v1/payments/providers/        ?is_active=
    GET/PATCH/DELETE /api/v1/payments/providers/{id}/    DELETE deactivates, never a hard delete
"""

from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import PaymentProvider
from ..serializers import PaymentProviderCreateSerializer, PaymentProviderSerializer, PaymentProviderUpdateSerializer
from ..services import create_provider, deactivate_provider, update_provider


class PaymentProviderViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = PaymentProvider.objects.all()
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return PaymentProviderCreateSerializer
        if self.action in ("update", "partial_update"):
            return PaymentProviderUpdateSerializer
        return PaymentProviderSerializer

    def get_permissions(self):
        code = {
            "create": "payments.provider.create",
            "update": "payments.provider.update",
            "partial_update": "payments.provider.update",
            "destroy": "payments.provider.delete",
        }.get(self.action, "payments.provider.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        return queryset.order_by("name")

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        provider = create_provider(tenant=request.tenant, **serializer.validated_data)
        return Response(PaymentProviderSerializer(provider).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        provider = update_provider(provider=self.get_object(), **serializer.validated_data)
        return Response(PaymentProviderSerializer(provider).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        deactivate_provider(provider=self.get_object())
        return Response(status=204)

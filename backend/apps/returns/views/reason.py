"""
    GET/POST         /api/v1/returns/reasons/        ?is_active=
    GET/PATCH/DELETE /api/v1/returns/reasons/{id}/    DELETE deactivates, never a hard delete
    POST             /api/v1/returns/reasons/{id}/activate/
    POST             /api/v1/returns/reasons/{id}/deactivate/

Mirrors apps.payments.views.payment_method.PaymentMethodViewSet exactly
— same system/tenant-custom split, same immutability guard.
"""

from django.db.models import Q
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import ReturnReason
from ..serializers import ReturnReasonCreateSerializer, ReturnReasonSerializer, ReturnReasonUpdateSerializer
from ..services import activate_return_reason, create_return_reason, deactivate_return_reason, update_return_reason


class ReturnReasonViewSet(
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = ReturnReasonSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return ReturnReasonCreateSerializer
        if self.action in ("update", "partial_update"):
            return ReturnReasonUpdateSerializer
        return ReturnReasonSerializer

    def get_permissions(self):
        code = {
            "create": "returns.reason.create",
            "update": "returns.reason.update",
            "partial_update": "returns.reason.update",
            "destroy": "returns.reason.delete",
            "activate": "returns.reason.update",
            "deactivate": "returns.reason.delete",
        }.get(self.action, "returns.reason.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        tenant = self.request.tenant
        queryset = ReturnReason.objects.filter(Q(tenant__isnull=True) | Q(tenant=tenant))
        params = self.request.query_params
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        return queryset.order_by("name")

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = create_return_reason(tenant=request.tenant, **serializer.validated_data)
        return Response(ReturnReasonSerializer(reason).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        reason = update_return_reason(reason=self.get_object(), **serializer.validated_data)
        return Response(ReturnReasonSerializer(reason).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        deactivate_return_reason(reason=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        reason = activate_return_reason(reason=self.get_object())
        return Response(ReturnReasonSerializer(reason).data)

    @action(detail=True, methods=["post"])
    def deactivate(self, request, public_id=None):
        reason = deactivate_return_reason(reason=self.get_object())
        return Response(ReturnReasonSerializer(reason).data)

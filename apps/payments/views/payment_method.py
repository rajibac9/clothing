"""
    GET/POST         /api/v1/payments/methods/        ?is_active=
    GET/PATCH/DELETE /api/v1/payments/methods/{id}/    DELETE deactivates, never a hard delete
    POST             /api/v1/payments/methods/{id}/activate/
    POST             /api/v1/payments/methods/{id}/deactivate/

Lists both the 5 seeded system methods (tenant=null) and this tenant's
own custom methods (spec section 9) — `is_system` rows reject any
write, enforced in the service layer (`update_payment_method()` etc.).
"""

from django.db.models import Q
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import PaymentMethod
from ..serializers import PaymentMethodCreateSerializer, PaymentMethodSerializer, PaymentMethodUpdateSerializer
from ..services import activate_payment_method, create_payment_method, deactivate_payment_method, update_payment_method


class PaymentMethodViewSet(
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = PaymentMethodSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return PaymentMethodCreateSerializer
        if self.action in ("update", "partial_update"):
            return PaymentMethodUpdateSerializer
        return PaymentMethodSerializer

    def get_permissions(self):
        code = {
            "create": "payments.method.create",
            "update": "payments.method.update",
            "partial_update": "payments.method.update",
            "destroy": "payments.method.delete",
            "activate": "payments.method.update",
            "deactivate": "payments.method.delete",
        }.get(self.action, "payments.method.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        tenant = self.request.tenant
        queryset = PaymentMethod.objects.filter(Q(tenant__isnull=True) | Q(tenant=tenant))
        params = self.request.query_params
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        return queryset.order_by("name")

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        method = create_payment_method(tenant=request.tenant, **serializer.validated_data)
        return Response(PaymentMethodSerializer(method).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        method = update_payment_method(method=self.get_object(), **serializer.validated_data)
        return Response(PaymentMethodSerializer(method).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        deactivate_payment_method(method=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        method = activate_payment_method(method=self.get_object())
        return Response(PaymentMethodSerializer(method).data)

    @action(detail=True, methods=["post"])
    def deactivate(self, request, public_id=None):
        method = deactivate_payment_method(method=self.get_object())
        return Response(PaymentMethodSerializer(method).data)

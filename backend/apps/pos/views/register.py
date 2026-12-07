"""
    GET/POST         /api/v1/pos/registers/        ?is_active= ?branch=
    GET/PATCH/DELETE /api/v1/pos/registers/{id}/     DELETE deactivates, never a hard delete
    POST             /api/v1/pos/registers/{id}/activate/
    POST             /api/v1/pos/registers/{id}/deactivate/
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import POSRegister
from ..serializers import POSRegisterCreateSerializer, POSRegisterSerializer, POSRegisterUpdateSerializer
from ..services import activate_register, create_register, deactivate_register, update_register
from .resolvers import resolve_branch, resolve_business, resolve_warehouse


class POSRegisterViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = POSRegister.objects.select_related("business", "branch", "warehouse").all()
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return POSRegisterCreateSerializer
        if self.action in ("update", "partial_update"):
            return POSRegisterUpdateSerializer
        return POSRegisterSerializer

    def get_permissions(self):
        code = {
            "create": "pos.register.create",
            "update": "pos.register.update",
            "partial_update": "pos.register.update",
            "destroy": "pos.register.delete",
            "activate": "pos.register.activate",
            "deactivate": "pos.register.deactivate",
        }.get(self.action, "pos.register.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        if params.get("branch"):
            queryset = queryset.filter(branch__public_id=params["branch"])
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        business = resolve_business(request.tenant)
        branch = resolve_branch(request.tenant, data.pop("branch_id"))
        warehouse = resolve_warehouse(request.tenant, data.pop("warehouse_id"))
        register = create_register(business=business, branch=branch, warehouse=warehouse, **data)
        return Response(POSRegisterSerializer(register).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        register = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        if "branch_id" in data:
            data["branch"] = resolve_branch(request.tenant, data.pop("branch_id"))
        if "warehouse_id" in data:
            data["warehouse"] = resolve_warehouse(request.tenant, data.pop("warehouse_id"))
        register = update_register(register=register, **data)
        return Response(POSRegisterSerializer(register).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        deactivate_register(register=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        register = activate_register(register=self.get_object())
        return Response(POSRegisterSerializer(register).data)

    @action(detail=True, methods=["post"])
    def deactivate(self, request, public_id=None):
        register = deactivate_register(register=self.get_object())
        return Response(POSRegisterSerializer(register).data)

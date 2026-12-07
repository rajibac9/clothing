"""
    GET/POST         /api/v1/customer-groups/       ?is_active=
    GET/PATCH/DELETE /api/v1/customer-groups/{id}/    DELETE deactivates, never a hard delete
"""

from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import CustomerGroup
from ..serializers import CustomerGroupCreateSerializer, CustomerGroupSerializer, CustomerGroupUpdateSerializer
from ..services import create_customer_group, deactivate_customer_group, update_customer_group


class CustomerGroupViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = CustomerGroup.objects.select_related("tenant").all()
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return CustomerGroupCreateSerializer
        if self.action in ("update", "partial_update"):
            return CustomerGroupUpdateSerializer
        return CustomerGroupSerializer

    def get_permissions(self):
        code = {
            "create": "customers.group.create",
            "update": "customers.group.update",
            "partial_update": "customers.group.update",
            "destroy": "customers.group.delete",
        }.get(self.action, "customers.group.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        is_active = self.request.query_params.get("is_active")
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() in ("true", "1", "yes"))
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        group = create_customer_group(tenant=request.tenant, **serializer.validated_data)
        return Response(CustomerGroupSerializer(group).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        group = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        group = update_customer_group(group=group, **serializer.validated_data)
        return Response(CustomerGroupSerializer(group).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        deactivate_customer_group(group=self.get_object())
        return Response(status=204)

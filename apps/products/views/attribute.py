from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import AttributeDefinition
from ..serializers import (
    AttributeDefinitionCreateSerializer,
    AttributeDefinitionSerializer,
    AttributeDefinitionUpdateSerializer,
)
from ..services import AttributeService


class AttributeDefinitionViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = AttributeDefinition.objects.select_related("tenant").all()
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return AttributeDefinitionCreateSerializer
        if self.action in ("update", "partial_update"):
            return AttributeDefinitionUpdateSerializer
        return AttributeDefinitionSerializer

    def get_permissions(self):
        code = {
            "create": "products.attribute.create",
            "update": "products.attribute.update",
            "partial_update": "products.attribute.update",
            "destroy": "products.attribute.delete",
        }.get(self.action, "products.attribute.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        attribute = AttributeService.create_attribute(tenant=request.tenant, **serializer.validated_data)
        return Response(AttributeDefinitionSerializer(attribute).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        attribute = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        attribute = AttributeService.update_attribute(attribute=attribute, **serializer.validated_data)
        return Response(AttributeDefinitionSerializer(attribute).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        attribute = self.get_object()
        AttributeService.deactivate_attribute(attribute=attribute)
        return Response(status=204)

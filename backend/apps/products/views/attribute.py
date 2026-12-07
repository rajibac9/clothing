from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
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
    queryset = AttributeDefinition.objects.select_related("tenant").prefetch_related("options").all()
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["name", "code"]
    ordering_fields = ["name", "code", "created_at"]
    ordering = ["name"]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("is_variant_attribute") is not None:
            queryset = queryset.filter(
                is_variant_attribute=params["is_variant_attribute"].lower() in ("true", "1", "yes")
            )
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        if params.get("code"):
            queryset = queryset.filter(code__iexact=params["code"])
        return queryset

    def get_serializer_class(self):
        if self.action == "create":
            return AttributeDefinitionCreateSerializer
        if self.action in ("update", "partial_update"):
            return AttributeDefinitionUpdateSerializer
        return AttributeDefinitionSerializer

    def get_permissions(self):
        code = {
            "create": "products.attribute.create",
            "seed_retail_presets": "products.attribute.create",
            "seed_clothing_specs": "products.attribute.create",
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

    @action(detail=False, methods=["post"], url_path="seed-retail-presets")
    def seed_retail_presets(self, request):
        attributes = AttributeService.seed_retail_presets(tenant=request.tenant)
        return Response(
            {"attributes": AttributeDefinitionSerializer(attributes, many=True).data},
            status=200,
        )

    @action(detail=False, methods=["post"], url_path="seed-clothing-specs")
    def seed_clothing_specs(self, request):
        attributes = AttributeService.seed_clothing_specs(tenant=request.tenant)
        return Response(
            {"attributes": AttributeDefinitionSerializer(attributes, many=True).data},
            status=200,
        )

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

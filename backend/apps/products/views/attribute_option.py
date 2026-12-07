from django.shortcuts import get_object_or_404
from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext

from ..models import AttributeDefinition, AttributeOption
from ..serializers import AttributeOptionCreateSerializer, AttributeOptionSerializer, AttributeOptionUpdateSerializer
from ..services import AttributeOptionService


class AttributeOptionViewSet(
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """
    Tenant scoping is one join deeper than usual (`attribute__tenant`),
    so this doesn't use apps.tenants.mixins.TenantScopedQuerySetMixin —
    same reasoning as apps.products.views.unit.UnitViewSet.
    """

    queryset = AttributeOption.objects.select_related("attribute", "attribute__tenant").all()
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return AttributeOptionCreateSerializer
        if self.action in ("update", "partial_update"):
            return AttributeOptionUpdateSerializer
        return AttributeOptionSerializer

    def get_permissions(self):
        code = {
            "create": "products.attribute_option.create",
            "update": "products.attribute_option.update",
            "partial_update": "products.attribute_option.update",
            "destroy": "products.attribute_option.delete",
        }.get(self.action, "products.attribute_option.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset().filter(attribute__tenant=self.request.tenant)
        attribute_id = self.request.query_params.get("attribute")
        if attribute_id:
            queryset = queryset.filter(attribute__public_id=attribute_id)
        is_active = self.request.query_params.get("is_active")
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() in ("true", "1", "yes"))
        return queryset

    def _resolve_attribute(self, tenant, attribute_id):
        return get_object_or_404(AttributeDefinition, public_id=attribute_id, tenant=tenant)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        attribute = self._resolve_attribute(request.tenant, data.pop("attribute_id"))
        option = AttributeOptionService.create_option(attribute=attribute, **data)
        return Response(AttributeOptionSerializer(option).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        option = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        option = AttributeOptionService.update_option(option=option, **serializer.validated_data)
        return Response(AttributeOptionSerializer(option).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        option = self.get_object()
        AttributeOptionService.deactivate_option(option=option)
        return Response(status=204)

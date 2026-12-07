from rest_framework import filters, mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import Brand
from ..serializers import BrandCreateSerializer, BrandSerializer, BrandUpdateSerializer
from ..services import BrandService


class BrandViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Brand.objects.select_related("tenant").all()
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["name", "slug", "description"]
    ordering_fields = ["name", "created_at"]
    ordering = ["name"]

    def get_serializer_class(self):
        if self.action == "create":
            return BrandCreateSerializer
        if self.action in ("update", "partial_update"):
            return BrandUpdateSerializer
        return BrandSerializer

    def get_permissions(self):
        code = {
            "create": "products.brand.create",
            "update": "products.brand.update",
            "partial_update": "products.brand.update",
            "destroy": "products.brand.delete",
        }.get(self.action, "products.brand.view")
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
        brand = BrandService.create_brand(tenant=request.tenant, **serializer.validated_data)
        return Response(BrandSerializer(brand).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        brand = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        brand = BrandService.update_brand(brand=brand, **serializer.validated_data)
        return Response(BrandSerializer(brand).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        brand = self.get_object()
        BrandService.deactivate_brand(brand=brand)
        return Response(status=204)

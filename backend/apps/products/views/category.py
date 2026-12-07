from django.shortcuts import get_object_or_404
from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import Category
from ..serializers import CategoryCreateSerializer, CategorySerializer, CategoryUpdateSerializer
from ..services import CategoryService


class CategoryViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Category.objects.select_related("tenant", "parent").all()
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["name", "slug", "description"]
    ordering_fields = ["name", "sort_order", "created_at"]
    ordering = ["sort_order", "name"]

    def get_serializer_class(self):
        if self.action == "create":
            return CategoryCreateSerializer
        if self.action in ("update", "partial_update"):
            return CategoryUpdateSerializer
        return CategorySerializer

    def get_permissions(self):
        code = {
            "create": "products.category.create",
            "seed_clothing_presets": "products.category.create",
            "update": "products.category.update",
            "partial_update": "products.category.update",
            "destroy": "products.category.delete",
        }.get(self.action, "products.category.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        is_active = self.request.query_params.get("is_active")
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() in ("true", "1", "yes"))
        parent_id = self.request.query_params.get("parent")
        if parent_id:
            queryset = queryset.filter(parent__public_id=parent_id)
        return queryset

    def _resolve_parent(self, tenant, parent_id):
        if parent_id is None:
            return None
        return get_object_or_404(Category, public_id=parent_id, tenant=tenant)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        parent = self._resolve_parent(request.tenant, data.pop("parent_id", None))
        category = CategoryService.create_category(tenant=request.tenant, parent=parent, **data)
        return Response(CategorySerializer(category).data, status=201)

    @action(detail=False, methods=["post"], url_path="seed-clothing-presets")
    def seed_clothing_presets(self, request):
        categories = CategoryService.seed_clothing_presets(tenant=request.tenant)
        return Response(
            {"categories": CategorySerializer(categories, many=True).data},
            status=200,
        )

    def partial_update(self, request, *args, **kwargs):
        category = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        update_kwargs = data
        if "parent_id" in data:
            update_kwargs["parent"] = self._resolve_parent(category.tenant, update_kwargs.pop("parent_id"))
        category = CategoryService.update_category(category=category, **update_kwargs)
        return Response(CategorySerializer(category).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        category = self.get_object()
        CategoryService.deactivate_category(category=category)
        return Response(status=204)

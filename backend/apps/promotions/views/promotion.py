"""
    GET/POST         /api/v1/promotions/           ?status= ?promotion_type= ?channel_scope= ?search= ?ordering=
    GET/PATCH/DELETE /api/v1/promotions/{id}/        DELETE only while never used (see services.delete_promotion)
    POST             /api/v1/promotions/{id}/activate/
    POST             /api/v1/promotions/{id}/pause/
    POST             /api/v1/promotions/{id}/archive/
    GET/POST         /api/v1/promotions/{id}/products/
    DELETE           /api/v1/promotions/{id}/products/{target_id}/
    GET/POST         /api/v1/promotions/{id}/variants/
    DELETE           /api/v1/promotions/{id}/variants/{target_id}/
    GET/POST         /api/v1/promotions/{id}/categories/
    DELETE           /api/v1/promotions/{id}/categories/{target_id}/
    GET/POST         /api/v1/promotions/{id}/brands/
    DELETE           /api/v1/promotions/{id}/brands/{target_id}/
    GET/POST         /api/v1/promotions/{id}/customers/
    DELETE           /api/v1/promotions/{id}/customers/{target_id}/
    GET/POST         /api/v1/promotions/{id}/customer-groups/
    DELETE           /api/v1/promotions/{id}/customer-groups/{target_id}/
    GET/POST         /api/v1/promotions/{id}/branches/
    DELETE           /api/v1/promotions/{id}/branches/{target_id}/
    GET              /api/v1/promotions/{id}/usage/

No arbitrary PATCH to `status` (mirrors Phase 18's own Employee
convention) — every lifecycle move goes through its own named action.
"""

from django.shortcuts import get_object_or_404
from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import (
    Promotion,
    PromotionBrandTarget,
    PromotionBranchTarget,
    PromotionCategoryTarget,
    PromotionCustomerGroupTarget,
    PromotionCustomerTarget,
    PromotionProductTarget,
    PromotionVariantTarget,
)
from ..resolvers import (
    resolve_brand,
    resolve_branch,
    resolve_business,
    resolve_category,
    resolve_customer,
    resolve_customer_group,
    resolve_product,
    resolve_variant,
)
from ..serializers import (
    BrandTargetInputSerializer,
    BrandTargetSerializer,
    BranchTargetInputSerializer,
    BranchTargetSerializer,
    CategoryTargetInputSerializer,
    CategoryTargetSerializer,
    CustomerGroupTargetInputSerializer,
    CustomerGroupTargetSerializer,
    CustomerTargetInputSerializer,
    CustomerTargetSerializer,
    ProductTargetInputSerializer,
    ProductTargetSerializer,
    PromotionCreateSerializer,
    PromotionSerializer,
    PromotionUpdateSerializer,
    PromotionUsageSerializer,
    VariantTargetInputSerializer,
    VariantTargetSerializer,
)
from ..services import (
    activate_promotion,
    add_brand_target,
    add_branch_target,
    add_category_target,
    add_customer_group_target,
    add_customer_target,
    add_product_target,
    add_variant_target,
    archive_promotion,
    create_promotion,
    delete_promotion,
    pause_promotion,
    remove_target,
    update_promotion,
)


class PromotionViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Promotion.objects.select_related("business", "created_by", "updated_by")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["name", "code", "description"]
    ordering_fields = ["created_at", "priority", "start_at", "end_at", "name"]
    ordering = ["-priority", "-created_at"]

    _TARGET_CONFIG = {
        "products": (PromotionProductTarget, "product_targets", resolve_product, "product_id", add_product_target, ProductTargetInputSerializer, ProductTargetSerializer),
        "variants": (PromotionVariantTarget, "variant_targets", resolve_variant, "variant_id", add_variant_target, VariantTargetInputSerializer, VariantTargetSerializer),
        "categories": (PromotionCategoryTarget, "category_targets", resolve_category, "category_id", add_category_target, CategoryTargetInputSerializer, CategoryTargetSerializer),
        "brands": (PromotionBrandTarget, "brand_targets", resolve_brand, "brand_id", add_brand_target, BrandTargetInputSerializer, BrandTargetSerializer),
        "customers": (PromotionCustomerTarget, "customer_targets", resolve_customer, "customer_id", add_customer_target, CustomerTargetInputSerializer, CustomerTargetSerializer),
        "customer_groups": (PromotionCustomerGroupTarget, "customer_group_targets", resolve_customer_group, "customer_group_id", add_customer_group_target, CustomerGroupTargetInputSerializer, CustomerGroupTargetSerializer),
        "branches": (PromotionBranchTarget, "branch_targets", resolve_branch, "branch_id", add_branch_target, BranchTargetInputSerializer, BranchTargetSerializer),
    }

    def get_serializer_class(self):
        if self.action == "create":
            return PromotionCreateSerializer
        if self.action == "partial_update":
            return PromotionUpdateSerializer
        return PromotionSerializer

    def get_permissions(self):
        code = {
            "create": "promotions.promotion.create",
            "partial_update": "promotions.promotion.update",
            "destroy": "promotions.promotion.delete",
            "activate": "promotions.promotion.activate",
            "pause": "promotions.promotion.pause",
            "archive": "promotions.promotion.archive",
            "usage": "promotions.usage.view",
        }.get(self.action)
        if code is None:
            resource_action = self.action
            if resource_action in self._TARGET_CONFIG:
                code = "promotions.promotion.create" if self.request.method == "POST" else "promotions.promotion.view"
            elif resource_action == "target_detail":
                code = "promotions.promotion.update"
            else:
                code = "promotions.promotion.view"
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("promotion_type"):
            queryset = queryset.filter(promotion_type=params["promotion_type"])
        if params.get("channel_scope"):
            queryset = queryset.filter(channel_scope=params["channel_scope"])
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        business = resolve_business(request.tenant)
        promotion = create_promotion(tenant=request.tenant, business=business, created_by=request.user, **serializer.validated_data)
        return Response(PromotionSerializer(promotion, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        promotion = update_promotion(promotion=self.get_object(), updated_by=request.user, **serializer.validated_data)
        return Response(PromotionSerializer(promotion, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        delete_promotion(promotion=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        promotion = activate_promotion(promotion=self.get_object(), actor=request.user)
        return Response(PromotionSerializer(promotion, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def pause(self, request, public_id=None):
        promotion = pause_promotion(promotion=self.get_object(), actor=request.user)
        return Response(PromotionSerializer(promotion, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def archive(self, request, public_id=None):
        promotion = archive_promotion(promotion=self.get_object(), actor=request.user)
        return Response(PromotionSerializer(promotion, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["get"])
    def usage(self, request, public_id=None):
        promotion = self.get_object()
        page = self.paginate_queryset(promotion.usages.select_related("customer", "sales_order", "coupon").all())
        return self.get_paginated_response(PromotionUsageSerializer(page, many=True).data)

    def _target_action(self, request, public_id, key):
        model, related_name, resolver, id_field, add_fn, input_serializer_cls, output_serializer_cls = self._TARGET_CONFIG[key]
        promotion = self.get_object()
        if request.method == "GET":
            page = self.paginate_queryset(getattr(promotion, related_name).all())
            return self.get_paginated_response(output_serializer_cls(page, many=True).data)
        serializer = input_serializer_cls(data=request.data)
        serializer.is_valid(raise_exception=True)
        target_obj = resolver(request.tenant, serializer.validated_data[id_field])
        target = add_fn(promotion=promotion, **{id_field.rsplit("_id", 1)[0]: target_obj})
        return Response(output_serializer_cls(target).data, status=201)

    @action(detail=True, methods=["get", "post"])
    def products(self, request, public_id=None):
        return self._target_action(request, public_id, "products")

    @action(detail=True, methods=["get", "post"])
    def variants(self, request, public_id=None):
        return self._target_action(request, public_id, "variants")

    @action(detail=True, methods=["get", "post"])
    def categories(self, request, public_id=None):
        return self._target_action(request, public_id, "categories")

    @action(detail=True, methods=["get", "post"])
    def brands(self, request, public_id=None):
        return self._target_action(request, public_id, "brands")

    @action(detail=True, methods=["get", "post"])
    def customers(self, request, public_id=None):
        return self._target_action(request, public_id, "customers")

    @action(detail=True, methods=["get", "post"], url_path="customer-groups")
    def customer_groups(self, request, public_id=None):
        return self._target_action(request, public_id, "customer_groups")

    @action(detail=True, methods=["get", "post"])
    def branches(self, request, public_id=None):
        return self._target_action(request, public_id, "branches")

    @action(
        detail=True,
        methods=["delete"],
        url_path=r"(?P<target_kind>products|variants|categories|brands|customers|customer-groups|branches)/(?P<target_id>[0-9]+)",
    )
    def target_detail(self, request, public_id=None, target_kind=None, target_id=None):
        key = "customer_groups" if target_kind == "customer-groups" else target_kind
        model, related_name, *_rest = self._TARGET_CONFIG[key]
        promotion = self.get_object()
        target = get_object_or_404(model, pk=target_id, promotion=promotion)
        remove_target(target=target)
        return Response(status=204)

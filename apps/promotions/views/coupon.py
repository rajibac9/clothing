"""
    GET/POST         /api/v1/coupons/           ?promotion= ?is_active= ?search=
    GET/PATCH/DELETE /api/v1/coupons/{id}/
    POST             /api/v1/coupons/{id}/activate/
    POST             /api/v1/coupons/{id}/deactivate/
"""

from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import CouponCode
from ..resolvers import resolve_promotion
from ..serializers import CouponCodeCreateSerializer, CouponCodeSerializer, CouponCodeUpdateSerializer
from ..services import activate_coupon, create_coupon, deactivate_coupon, delete_coupon, update_coupon


class CouponCodeViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = CouponCode.objects.select_related("promotion", "business")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    filter_backends = [filters.SearchFilter]
    search_fields = ["code"]

    def get_serializer_class(self):
        if self.action == "create":
            return CouponCodeCreateSerializer
        if self.action == "partial_update":
            return CouponCodeUpdateSerializer
        return CouponCodeSerializer

    def get_permissions(self):
        code = {
            "create": "promotions.coupon.create",
            "partial_update": "promotions.coupon.update",
            "destroy": "promotions.coupon.delete",
            "activate": "promotions.coupon.activate",
            "deactivate": "promotions.coupon.deactivate",
        }.get(self.action, "promotions.coupon.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("promotion"):
            queryset = queryset.filter(promotion__public_id=params["promotion"])
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        promotion = resolve_promotion(request.tenant, data.pop("promotion_id"))
        coupon = create_coupon(promotion=promotion, created_by=request.user, **data)
        return Response(CouponCodeSerializer(coupon, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        coupon = update_coupon(coupon=self.get_object(), **serializer.validated_data)
        return Response(CouponCodeSerializer(coupon, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        delete_coupon(coupon=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        coupon = activate_coupon(coupon=self.get_object())
        return Response(CouponCodeSerializer(coupon, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def deactivate(self, request, public_id=None):
        coupon = deactivate_coupon(coupon=self.get_object())
        return Response(CouponCodeSerializer(coupon, context=self.get_serializer_context()).data)

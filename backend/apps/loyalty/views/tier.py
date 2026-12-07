"""
    GET/POST         /api/v1/loyalty/tiers/        ?program= ?is_active=
    GET/PATCH/DELETE /api/v1/loyalty/tiers/{id}/     DELETE only if no account currently holds it
"""

from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import LoyaltyTier
from ..resolvers import resolve_program
from ..serializers import LoyaltyTierCreateSerializer, LoyaltyTierSerializer, LoyaltyTierUpdateSerializer
from ..services import create_loyalty_tier, delete_loyalty_tier, update_loyalty_tier


class LoyaltyTierViewSet(SuccessEnvelopeMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    queryset = LoyaltyTier.objects.select_related("program", "program__business")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return LoyaltyTierCreateSerializer
        if self.action == "partial_update":
            return LoyaltyTierUpdateSerializer
        return LoyaltyTierSerializer

    def get_permissions(self):
        code = {
            "create": "loyalty.tier.create",
            "partial_update": "loyalty.tier.update",
            "destroy": "loyalty.tier.delete",
        }.get(self.action, "loyalty.tier.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset().filter(program__business__tenant=self.request.tenant)
        params = self.request.query_params
        if params.get("program"):
            queryset = queryset.filter(program__public_id=params["program"])
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        program = resolve_program(request.tenant, data.pop("program_id"))
        tier = create_loyalty_tier(program=program, **data)
        return Response(LoyaltyTierSerializer(tier, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        tier = update_loyalty_tier(tier=self.get_object(), **serializer.validated_data)
        return Response(LoyaltyTierSerializer(tier, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        delete_loyalty_tier(tier=self.get_object())
        return Response(status=204)

"""
    GET/POST         /api/v1/loyalty/programs/        ?is_active= ?search=
    GET/PATCH/DELETE /api/v1/loyalty/programs/{id}/    DELETE only if never enrolled
    POST             /api/v1/loyalty/programs/{id}/activate/
    POST             /api/v1/loyalty/programs/{id}/deactivate/
"""

from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import LoyaltyProgram
from ..resolvers import resolve_business
from ..serializers import LoyaltyProgramCreateSerializer, LoyaltyProgramSerializer, LoyaltyProgramUpdateSerializer
from ..services import activate_loyalty_program, create_loyalty_program, deactivate_loyalty_program, delete_loyalty_program, update_loyalty_program


class LoyaltyProgramViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = LoyaltyProgram.objects.select_related("business", "created_by", "updated_by")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    filter_backends = [filters.SearchFilter]
    search_fields = ["name", "code"]

    def get_serializer_class(self):
        if self.action == "create":
            return LoyaltyProgramCreateSerializer
        if self.action == "partial_update":
            return LoyaltyProgramUpdateSerializer
        return LoyaltyProgramSerializer

    def get_permissions(self):
        code = {
            "create": "loyalty.program.create",
            "partial_update": "loyalty.program.update",
            "destroy": "loyalty.program.delete",
            "activate": "loyalty.program.activate",
            "deactivate": "loyalty.program.deactivate",
        }.get(self.action, "loyalty.program.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        business = resolve_business(request.tenant)
        program = create_loyalty_program(tenant=request.tenant, business=business, created_by=request.user, **serializer.validated_data)
        return Response(LoyaltyProgramSerializer(program, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        program = update_loyalty_program(program=self.get_object(), updated_by=request.user, **serializer.validated_data)
        return Response(LoyaltyProgramSerializer(program, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        delete_loyalty_program(program=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        program = activate_loyalty_program(program=self.get_object(), actor=request.user)
        return Response(LoyaltyProgramSerializer(program, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def deactivate(self, request, public_id=None):
        program = deactivate_loyalty_program(program=self.get_object(), actor=request.user)
        return Response(LoyaltyProgramSerializer(program, context=self.get_serializer_context()).data)

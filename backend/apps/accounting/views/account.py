"""
    GET/POST         /api/v1/accounting/accounts/        ?account_type= ?parent= ?is_active=
    GET/PATCH/DELETE /api/v1/accounting/accounts/{id}/    DELETE deactivates, never a hard delete
    POST             /api/v1/accounting/accounts/{id}/activate/
"""

from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import Account
from ..resolvers import resolve_account, resolve_business
from ..serializers import AccountCreateSerializer, AccountSerializer, AccountUpdateSerializer
from ..services import activate_account, create_account, deactivate_account, update_account


class AccountViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Account.objects.select_related("parent", "business")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name", "account_type"]
    ordering = ["code"]

    def get_serializer_class(self):
        if self.action == "create":
            return AccountCreateSerializer
        if self.action in ("update", "partial_update"):
            return AccountUpdateSerializer
        return AccountSerializer

    def get_permissions(self):
        code = {
            "create": "accounting.account.create",
            "update": "accounting.account.update",
            "partial_update": "accounting.account.update",
            "destroy": "accounting.account.delete",
            "activate": "accounting.account.activate",
        }.get(self.action, "accounting.account.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("account_type"):
            queryset = queryset.filter(account_type=params["account_type"])
        if params.get("parent"):
            queryset = queryset.filter(parent__public_id=params["parent"])
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        parent = resolve_account(request.tenant, data.pop("parent_id", None))
        business = resolve_business(request.tenant)
        account = create_account(business=business, parent=parent, **data)
        return Response(AccountSerializer(account).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        if "parent_id" in data:
            data["parent"] = resolve_account(request.tenant, data.pop("parent_id"))
        account = update_account(account=self.get_object(), **data)
        return Response(AccountSerializer(account).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        deactivate_account(account=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        account = activate_account(account=self.get_object())
        return Response(AccountSerializer(account).data)

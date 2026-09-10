"""
    GET/POST  /api/v1/accounting/mappings/          ?mapping_type= ?is_active=
    GET       /api/v1/accounting/mappings/{mapping_type}/
    PATCH     /api/v1/accounting/mappings/{mapping_type}/    re-point it at a different account

POST both creates and updates (`set_account_mapping()` is an upsert) —
there is at most one mapping per `(tenant, mapping_type)`, so
`mapping_type` itself is the natural lookup key, never a surrogate id.
"""

from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import AccountingAccountMapping
from ..resolvers import resolve_account
from ..serializers import AccountingAccountMappingSerializer, SetAccountMappingSerializer
from ..services import deactivate_account_mapping, set_account_mapping


class AccountingAccountMappingViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    queryset = AccountingAccountMapping.objects.select_related("account")
    serializer_class = AccountingAccountMappingSerializer
    lookup_field = "mapping_type"
    http_method_names = ["get", "post", "delete", "head", "options"]

    def get_permissions(self):
        code = {
            "create": "accounting.mapping.create",
            "destroy": "accounting.mapping.update",
        }.get(self.action, "accounting.mapping.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = SetAccountMappingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        account = resolve_account(request.tenant, data.pop("account_id"))
        mapping = set_account_mapping(tenant=request.tenant, account=account, **data)
        return Response(AccountingAccountMappingSerializer(mapping).data, status=201)

    def destroy(self, request, *args, **kwargs):
        deactivate_account_mapping(mapping=self.get_object())
        return Response(status=204)

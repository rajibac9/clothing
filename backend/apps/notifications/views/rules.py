"""
    GET/POST         /api/v1/notifications/rules/
    GET/PATCH/DELETE /api/v1/notifications/rules/{id}/

RBAC-gated tenant-wide configuration (spec section 82) — distinct from
`notifications.py`'s self-scoped mailbox endpoints. `get_queryset` uses
`.for_tenant()` directly (not `TenantScopedQuerySetMixin`'s
`perform_create`, which would try to stamp a `tenant=` kwarg this
model doesn't have — `AlertRule` is `BusinessOwnedModel`, see its own
docstring) — `create`/`partial_update` resolve `business` explicitly and
pass it to `rules.py`'s own service functions instead.
"""

from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import AlertRule
from ..resolvers import resolve_business
from ..rules import create_alert_rule, delete_alert_rule, update_alert_rule
from ..serializers import AlertRuleSerializer, AlertRuleUpdateSerializer, AlertRuleWriteSerializer


class AlertRuleViewSet(
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = AlertRule.objects.select_related("business", "created_by")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return AlertRuleWriteSerializer
        if self.action == "partial_update":
            return AlertRuleUpdateSerializer
        return AlertRuleSerializer

    def get_permissions(self):
        code = {
            "create": "notifications.rule.create",
            "partial_update": "notifications.rule.update",
            "destroy": "notifications.rule.delete",
        }.get(self.action, "notifications.rule.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        return super().get_queryset().for_tenant(self.request.tenant)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        business = resolve_business(request.tenant)
        rule = create_alert_rule(business=business, created_by=request.user, **serializer.validated_data)
        return Response(AlertRuleSerializer(rule).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        rule = update_alert_rule(rule=self.get_object(), **serializer.validated_data)
        return Response(AlertRuleSerializer(rule).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        delete_alert_rule(rule=self.get_object())
        return Response(status=204)

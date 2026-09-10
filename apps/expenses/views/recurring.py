"""
    GET/POST         /api/v1/recurring-expenses/        ?is_active= ?category= ?frequency=
    GET/PATCH/DELETE /api/v1/recurring-expenses/{id}/    DELETE deactivates, never a hard delete
    POST             /api/v1/recurring-expenses/{id}/generate/   on-demand generation, see services/recurring.py
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import RecurringExpenseTemplate
from ..resolvers import resolve_branch, resolve_business, resolve_category, resolve_payee, resolve_payment_method, resolve_warehouse
from ..serializers import (
    ExpenseSerializer,
    RecurringExpenseTemplateCreateSerializer,
    RecurringExpenseTemplateSerializer,
    RecurringExpenseTemplateUpdateSerializer,
)
from ..services import (
    activate_recurring_template,
    create_recurring_template,
    deactivate_recurring_template,
    generate_expense_from_template,
    update_recurring_template,
)


class RecurringExpenseTemplateViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = RecurringExpenseTemplate.objects.select_related("category", "payee", "branch", "warehouse", "payment_method")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return RecurringExpenseTemplateCreateSerializer
        if self.action in ("update", "partial_update"):
            return RecurringExpenseTemplateUpdateSerializer
        return RecurringExpenseTemplateSerializer

    def get_permissions(self):
        code = {
            "create": "expenses.recurring.create",
            "update": "expenses.recurring.update",
            "partial_update": "expenses.recurring.update",
            "destroy": "expenses.recurring.delete",
            "generate": "expenses.recurring.generate",
        }.get(self.action, "expenses.recurring.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        if params.get("category"):
            queryset = queryset.filter(category__public_id=params["category"])
        if params.get("frequency"):
            queryset = queryset.filter(frequency=params["frequency"])
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        data["category"] = resolve_category(request.tenant, data.pop("category_id"))
        data["payee"] = resolve_payee(request.tenant, data.pop("payee_id", None))
        data["branch"] = resolve_branch(request.tenant, data.pop("branch_id", None))
        data["warehouse"] = resolve_warehouse(request.tenant, data.pop("warehouse_id", None))
        data["payment_method"] = resolve_payment_method(request.tenant, data.pop("payment_method_id", None))
        business = resolve_business(request.tenant)
        template = create_recurring_template(tenant=request.tenant, business=business, created_by=request.user, **data)
        return Response(RecurringExpenseTemplateSerializer(template).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        if "payee_id" in data:
            data["payee"] = resolve_payee(request.tenant, data.pop("payee_id"))
        if "branch_id" in data:
            data["branch"] = resolve_branch(request.tenant, data.pop("branch_id"))
        if "warehouse_id" in data:
            data["warehouse"] = resolve_warehouse(request.tenant, data.pop("warehouse_id"))
        if "payment_method_id" in data:
            data["payment_method"] = resolve_payment_method(request.tenant, data.pop("payment_method_id"))
        template = update_recurring_template(template=self.get_object(), **data)
        return Response(RecurringExpenseTemplateSerializer(template).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        deactivate_recurring_template(template=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def generate(self, request, public_id=None):
        expense = generate_expense_from_template(template=self.get_object(), actor=request.user)
        return Response(ExpenseSerializer(expense).data, status=201)

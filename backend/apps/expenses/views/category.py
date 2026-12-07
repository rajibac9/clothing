"""
    GET/POST         /api/v1/expense-categories/        ?is_active= ?parent=
    GET/PATCH/DELETE /api/v1/expense-categories/{id}/    DELETE deactivates, never a hard delete
    POST             /api/v1/expense-categories/{id}/activate/
    POST             /api/v1/expense-categories/{id}/deactivate/
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import ExpenseCategory
from ..resolvers import resolve_category
from ..serializers import ExpenseCategoryCreateSerializer, ExpenseCategorySerializer, ExpenseCategoryUpdateSerializer
from ..services import activate_expense_category, create_expense_category, deactivate_expense_category, update_expense_category


class ExpenseCategoryViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = ExpenseCategory.objects.select_related("parent").all()
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return ExpenseCategoryCreateSerializer
        if self.action in ("update", "partial_update"):
            return ExpenseCategoryUpdateSerializer
        return ExpenseCategorySerializer

    def get_permissions(self):
        code = {
            "create": "expenses.category.create",
            "update": "expenses.category.update",
            "partial_update": "expenses.category.update",
            "destroy": "expenses.category.delete",
            "activate": "expenses.category.update",
            "deactivate": "expenses.category.delete",
        }.get(self.action, "expenses.category.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        if params.get("parent"):
            queryset = queryset.filter(parent__public_id=params["parent"])
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        parent_id = data.pop("parent_id", None)
        parent = resolve_category(request.tenant, parent_id) if parent_id else None
        category = create_expense_category(tenant=request.tenant, parent=parent, **data)
        return Response(ExpenseCategorySerializer(category).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        if "parent_id" in data:
            parent_id = data.pop("parent_id")
            data["parent"] = resolve_category(request.tenant, parent_id) if parent_id else None
        category = update_expense_category(category=self.get_object(), **data)
        return Response(ExpenseCategorySerializer(category).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        deactivate_expense_category(category=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        category = activate_expense_category(category=self.get_object())
        return Response(ExpenseCategorySerializer(category).data)

    @action(detail=True, methods=["post"])
    def deactivate(self, request, public_id=None):
        category = deactivate_expense_category(category=self.get_object())
        return Response(ExpenseCategorySerializer(category).data)

"""
    GET/POST         /api/v1/expense-payees/        ?is_active= ?payee_type=
    GET/PATCH/DELETE /api/v1/expense-payees/{id}/    DELETE deactivates, never a hard delete
    POST             /api/v1/expense-payees/{id}/activate/
    POST             /api/v1/expense-payees/{id}/deactivate/
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import ExpensePayee
from ..serializers import ExpensePayeeCreateSerializer, ExpensePayeeSerializer, ExpensePayeeUpdateSerializer
from ..services import activate_expense_payee, create_expense_payee, deactivate_expense_payee, update_expense_payee


class ExpensePayeeViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = ExpensePayee.objects.all()
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return ExpensePayeeCreateSerializer
        if self.action in ("update", "partial_update"):
            return ExpensePayeeUpdateSerializer
        return ExpensePayeeSerializer

    def get_permissions(self):
        code = {
            "create": "expenses.payee.create",
            "update": "expenses.payee.update",
            "partial_update": "expenses.payee.update",
            "destroy": "expenses.payee.delete",
            "activate": "expenses.payee.update",
            "deactivate": "expenses.payee.delete",
        }.get(self.action, "expenses.payee.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        if params.get("payee_type"):
            queryset = queryset.filter(payee_type=params["payee_type"])
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payee = create_expense_payee(tenant=request.tenant, **serializer.validated_data)
        return Response(ExpensePayeeSerializer(payee).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        payee = update_expense_payee(payee=self.get_object(), **serializer.validated_data)
        return Response(ExpensePayeeSerializer(payee).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        deactivate_expense_payee(payee=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        payee = activate_expense_payee(payee=self.get_object())
        return Response(ExpensePayeeSerializer(payee).data)

    @action(detail=True, methods=["post"])
    def deactivate(self, request, public_id=None):
        payee = deactivate_expense_payee(payee=self.get_object())
        return Response(ExpensePayeeSerializer(payee).data)

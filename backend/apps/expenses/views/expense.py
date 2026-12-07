"""
    GET/POST         /api/v1/expenses/        ?category= ?payee= ?supplier= ?branch= ?warehouse=
                                                ?status= ?payment_method= ?currency= ?created_by= ?approved_by=
                                                ?expense_date_from= ?expense_date_to= ?min_amount= ?max_amount=
                                                ?search= ?ordering=
    GET/PATCH/DELETE /api/v1/expenses/{id}/     PATCH only while DRAFT (notes excepted); DELETE only while DRAFT
    POST             /api/v1/expenses/{id}/submit/
    POST             /api/v1/expenses/{id}/approve/
    POST             /api/v1/expenses/{id}/reject/
    POST             /api/v1/expenses/{id}/pay/
    POST             /api/v1/expenses/{id}/cancel/
    GET/POST         /api/v1/expenses/{id}/attachments/
    DELETE           /api/v1/expense-attachments/{id}/   (see views/attachment.py)

No arbitrary PATCH to `status`/`approved_by`/etc. (spec section 23) —
every lifecycle move goes through its own named action, which alone
calls the service that verifies both the permission AND the state
transition.
"""

from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import Expense
from ..resolvers import (
    resolve_branch,
    resolve_business,
    resolve_category,
    resolve_employee,
    resolve_payee,
    resolve_payment_method,
    resolve_supplier,
    resolve_warehouse,
)
from ..serializers import ExpenseAttachmentCreateSerializer, ExpenseAttachmentSerializer, ExpenseCreateSerializer, ExpenseSerializer, ExpenseUpdateSerializer, PayExpenseSerializer, RejectExpenseSerializer
from ..services import (
    add_expense_attachment,
    approve_expense,
    cancel_expense,
    create_expense,
    delete_draft_expense,
    pay_expense,
    reject_expense,
    submit_expense,
    update_expense,
)


class ExpenseViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Expense.objects.select_related(
        "business", "category", "payee", "supplier", "branch", "warehouse", "employee", "payment_method",
        "created_by", "submitted_by", "approved_by", "rejected_by", "paid_by", "cancelled_by",
    ).prefetch_related("attachments")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["expense_number", "description", "reference_number", "payee__name"]
    ordering_fields = ["created_at", "expense_date", "total_amount", "expense_number", "status"]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        if self.action == "create":
            return ExpenseCreateSerializer
        if self.action in ("update", "partial_update"):
            return ExpenseUpdateSerializer
        return ExpenseSerializer

    def get_permissions(self):
        code = {
            "create": "expenses.expense.create",
            "update": "expenses.expense.update",
            "partial_update": "expenses.expense.update",
            "destroy": "expenses.expense.delete",
            "submit": "expenses.expense.submit",
            "approve": "expenses.expense.approve",
            "reject": "expenses.expense.reject",
            "pay": "expenses.expense.pay",
            "cancel": "expenses.expense.cancel",
            "attachments": "expenses.attachment.upload" if self.request.method == "POST" else "expenses.attachment.view",
        }.get(self.action, "expenses.expense.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset().distinct()
        params = self.request.query_params
        if params.get("category"):
            queryset = queryset.filter(category__public_id=params["category"])
        if params.get("payee"):
            queryset = queryset.filter(payee__public_id=params["payee"])
        if params.get("supplier"):
            queryset = queryset.filter(supplier__public_id=params["supplier"])
        if params.get("branch"):
            queryset = queryset.filter(branch__public_id=params["branch"])
        if params.get("warehouse"):
            queryset = queryset.filter(warehouse__public_id=params["warehouse"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("payment_method"):
            queryset = queryset.filter(payment_method__public_id=params["payment_method"])
        if params.get("currency"):
            queryset = queryset.filter(currency=params["currency"])
        if params.get("created_by"):
            queryset = queryset.filter(created_by__public_id=params["created_by"])
        if params.get("approved_by"):
            queryset = queryset.filter(approved_by__public_id=params["approved_by"])
        if params.get("expense_date_from"):
            queryset = queryset.filter(expense_date__gte=params["expense_date_from"])
        if params.get("expense_date_to"):
            queryset = queryset.filter(expense_date__lte=params["expense_date_to"])
        if params.get("min_amount"):
            queryset = queryset.filter(total_amount__gte=params["min_amount"])
        if params.get("max_amount"):
            queryset = queryset.filter(total_amount__lte=params["max_amount"])
        return queryset

    def _resolve_relations(self, tenant, data):
        data["category"] = resolve_category(tenant, data.pop("category_id"))
        data["payee"] = resolve_payee(tenant, data.pop("payee_id", None))
        data["supplier"] = resolve_supplier(tenant, data.pop("supplier_id", None))
        data["branch"] = resolve_branch(tenant, data.pop("branch_id", None))
        data["warehouse"] = resolve_warehouse(tenant, data.pop("warehouse_id", None))
        data["employee"] = resolve_employee(data.pop("employee_id", None))
        data["payment_method"] = resolve_payment_method(tenant, data.pop("payment_method_id", None))
        return data

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = self._resolve_relations(request.tenant, dict(serializer.validated_data))
        business = resolve_business(request.tenant)
        expense = create_expense(tenant=request.tenant, business=business, created_by=request.user, **data)
        return Response(ExpenseSerializer(expense).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        for field, id_key, resolver in [
            ("category", "category_id", resolve_category),
            ("supplier", "supplier_id", resolve_supplier),
        ]:
            if id_key in data:
                data[field] = resolver(request.tenant, data.pop(id_key))
        for field, id_key, resolver in [("branch", "branch_id", resolve_branch), ("warehouse", "warehouse_id", resolve_warehouse)]:
            if id_key in data:
                data[field] = resolver(request.tenant, data.pop(id_key))
        if "payee_id" in data:
            data["payee"] = resolve_payee(request.tenant, data.pop("payee_id"))
        if "employee_id" in data:
            data["employee"] = resolve_employee(data.pop("employee_id"))
        if "payment_method_id" in data:
            data["payment_method"] = resolve_payment_method(request.tenant, data.pop("payment_method_id"))
        expense = update_expense(expense=self.get_object(), tenant=request.tenant, **data)
        return Response(ExpenseSerializer(expense).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        delete_draft_expense(expense=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def submit(self, request, public_id=None):
        expense = submit_expense(expense=self.get_object(), actor=request.user)
        return Response(ExpenseSerializer(expense).data)

    @action(detail=True, methods=["post"])
    def approve(self, request, public_id=None):
        expense = approve_expense(expense=self.get_object(), actor=request.user, tenant=request.tenant)
        return Response(ExpenseSerializer(expense).data)

    @action(detail=True, methods=["post"])
    def reject(self, request, public_id=None):
        serializer = RejectExpenseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        expense = reject_expense(expense=self.get_object(), actor=request.user, **serializer.validated_data)
        return Response(ExpenseSerializer(expense).data)

    @action(detail=True, methods=["post"])
    def pay(self, request, public_id=None):
        serializer = PayExpenseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        payment_method = resolve_payment_method(request.tenant, data.pop("payment_method_id", None))
        expense = pay_expense(expense=self.get_object(), actor=request.user, payment_method=payment_method, **data)
        return Response(ExpenseSerializer(expense).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, public_id=None):
        expense = cancel_expense(expense=self.get_object(), actor=request.user)
        return Response(ExpenseSerializer(expense).data)

    @action(detail=True, methods=["get", "post"])
    def attachments(self, request, public_id=None):
        expense = self.get_object()
        if request.method == "POST":
            serializer = ExpenseAttachmentCreateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            attachment = add_expense_attachment(expense=expense, uploaded_by=request.user, **serializer.validated_data)
            return Response(ExpenseAttachmentSerializer(attachment).data, status=201)

        queryset = expense.attachments.all()
        page = self.paginate_queryset(queryset)
        return self.get_paginated_response(ExpenseAttachmentSerializer(page, many=True).data)

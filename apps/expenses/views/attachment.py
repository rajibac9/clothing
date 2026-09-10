"""
    DELETE /api/v1/expense-attachments/{id}/

Nested-resource, plain-integer-id convention (Development Rule — same
class of record as `.../lines/{line_id}/` on Purchase Orders, Sales
Orders, POS Carts, Sales Returns) — never independently sensitive to
enumerate, always reached through its owning Expense's own
tenant-scoped queryset first, so cross-tenant access 404s exactly like
every other nested resource in this project.
"""

from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext

from ..models import ExpenseAttachment
from ..services import delete_expense_attachment


class ExpenseAttachmentViewSet(mixins.DestroyModelMixin, viewsets.GenericViewSet):
    queryset = ExpenseAttachment.objects.select_related("expense__business")
    http_method_names = ["delete", "head", "options"]

    def get_permissions(self):
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission("expenses.attachment.delete")()]

    def get_queryset(self):
        return super().get_queryset().filter(expense__business__tenant=self.request.tenant)

    def destroy(self, request, *args, **kwargs):
        delete_expense_attachment(attachment=self.get_object())
        return Response(status=204)

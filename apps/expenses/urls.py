from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import ExpenseAttachmentViewSet, ExpenseCategoryViewSet, ExpensePayeeViewSet, ExpenseViewSet, RecurringExpenseTemplateViewSet

router = SimpleRouter()
router.register("expense-categories", ExpenseCategoryViewSet, basename="expense-category")
router.register("expense-payees", ExpensePayeeViewSet, basename="expense-payee")
router.register("expense-attachments", ExpenseAttachmentViewSet, basename="expense-attachment")
router.register("recurring-expenses", RecurringExpenseTemplateViewSet, basename="recurring-expense")
router.register("expenses", ExpenseViewSet, basename="expense")

urlpatterns = [
    path("", include(router.urls)),
]

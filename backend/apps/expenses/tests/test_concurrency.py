"""
Phase 16 spec section 29 — two concurrent lifecycle transitions on the
same Expense must serialize, never both succeed and double-process a
payment. TransactionTestCase for the same reason as every other
concurrency suite in this project.
"""

import threading
from decimal import Decimal

from django.db import connection
from django.test import TransactionTestCase

from common.exceptions.exceptions import ApplicationError

from apps.expenses.models import Expense, ExpenseStatus
from apps.expenses.services import approve_expense, pay_expense, submit_expense

from .factories import make_category, make_expense, make_tenant_with_business


class ExpensePayConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.category = make_category(self.tenant)
        expense = make_expense(self.tenant, self.business, category=self.category, subtotal=Decimal("100"), created_by=self.owner)
        expense = submit_expense(expense=expense, actor=self.owner)
        self.expense = approve_expense(expense=expense, actor=self.owner, tenant=self.tenant)

    def test_two_concurrent_pay_requests_only_one_succeeds(self):
        results = []

        def _pay():
            try:
                pay_expense(expense=self.expense, actor=self.owner)
                results.append("ok")
            except ApplicationError:
                results.append("rejected")
            finally:
                connection.close()

        thread_a = threading.Thread(target=_pay)
        thread_b = threading.Thread(target=_pay)
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(sorted(results), ["ok", "rejected"])
        expense = Expense.objects.get(pk=self.expense.pk)
        self.assertEqual(expense.status, ExpenseStatus.PAID)

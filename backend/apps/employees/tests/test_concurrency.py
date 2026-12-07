"""
Phase 18 spec section 31 — concurrent employee-number generation and
lifecycle transitions must serialize, never produce a duplicate number
or a double-processed transition. TransactionTestCase for the same
reason as every other concurrency suite in this project.
"""

import threading

from django.db import connection
from django.test import TransactionTestCase

from common.exceptions.exceptions import ApplicationError

from apps.employees.models import Employee, EmploymentStatus
from apps.employees.services import create_employee, suspend_employee

from .factories import make_tenant_with_business


class EmployeeNumberConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_two_concurrent_creates_get_different_numbers(self):
        results = []

        def _create(name):
            try:
                employee = create_employee(tenant=self.tenant, business=self.business, first_name=name, last_name="Test", hire_date="2026-01-01")
                results.append(employee.employee_number)
            finally:
                connection.close()

        thread_a = threading.Thread(target=_create, args=("A",))
        thread_b = threading.Thread(target=_create, args=("B",))
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(len(results), 2)
        self.assertEqual(len(set(results)), 2)  # never the same number twice


class EmployeeLifecycleConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.employee = create_employee(tenant=self.tenant, business=self.business, first_name="A", last_name="B", hire_date="2026-01-01")

    def test_two_concurrent_suspend_requests_only_one_succeeds(self):
        results = []

        def _suspend():
            try:
                suspend_employee(employee=self.employee, actor=self.owner)
                results.append("ok")
            except ApplicationError:
                results.append("rejected")
            finally:
                connection.close()

        thread_a = threading.Thread(target=_suspend)
        thread_b = threading.Thread(target=_suspend)
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(sorted(results), ["ok", "rejected"])
        employee = Employee.objects.get(pk=self.employee.pk)
        self.assertEqual(employee.employment_status, EmploymentStatus.SUSPENDED)

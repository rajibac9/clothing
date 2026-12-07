from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.employees.models import EmploymentStatus
from apps.employees.services import activate_employee, resign_employee, retire_employee, suspend_employee, terminate_employee

from .factories import make_employee, make_tenant_with_business


class EmployeeLifecycleTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.employee = make_employee(self.tenant, self.business, created_by=self.owner)

    def test_suspend_from_active(self):
        employee = suspend_employee(employee=self.employee, actor=self.owner)
        self.assertEqual(employee.employment_status, EmploymentStatus.SUSPENDED)
        self.assertTrue(employee.is_active)  # still "with the company"
        self.assertIsNotNone(employee.status_changed_at)

    def test_reactivate_from_suspended(self):
        employee = suspend_employee(employee=self.employee, actor=self.owner)
        employee = activate_employee(employee=employee, actor=self.owner)
        self.assertEqual(employee.employment_status, EmploymentStatus.ACTIVE)

    def test_cannot_activate_already_active(self):
        with self.assertRaises(ApplicationError):
            activate_employee(employee=self.employee, actor=self.owner)

    def test_terminate_requires_reason(self):
        with self.assertRaises(ApplicationError):
            terminate_employee(employee=self.employee, actor=self.owner, termination_reason="")

    def test_terminate_from_active(self):
        employee = terminate_employee(employee=self.employee, actor=self.owner, termination_reason="Policy violation")
        self.assertEqual(employee.employment_status, EmploymentStatus.TERMINATED)
        self.assertFalse(employee.is_active)
        self.assertEqual(employee.termination_reason, "Policy violation")
        self.assertIsNotNone(employee.termination_date)

    def test_terminate_from_suspended(self):
        employee = suspend_employee(employee=self.employee, actor=self.owner)
        employee = terminate_employee(employee=employee, actor=self.owner, termination_reason="Extended absence")
        self.assertEqual(employee.employment_status, EmploymentStatus.TERMINATED)

    def test_resign_from_active(self):
        employee = resign_employee(employee=self.employee, actor=self.owner)
        self.assertEqual(employee.employment_status, EmploymentStatus.RESIGNED)
        self.assertFalse(employee.is_active)

    def test_retire_from_active(self):
        employee = retire_employee(employee=self.employee, actor=self.owner)
        self.assertEqual(employee.employment_status, EmploymentStatus.RETIRED)
        self.assertFalse(employee.is_active)

    def test_terminated_is_terminal(self):
        employee = terminate_employee(employee=self.employee, actor=self.owner, termination_reason="Cause")
        with self.assertRaises(ApplicationError):
            activate_employee(employee=employee, actor=self.owner)
        with self.assertRaises(ApplicationError):
            suspend_employee(employee=employee, actor=self.owner)

    def test_resigned_is_terminal(self):
        employee = resign_employee(employee=self.employee, actor=self.owner)
        with self.assertRaises(ApplicationError):
            terminate_employee(employee=employee, actor=self.owner, termination_reason="x")

    def test_retired_is_terminal(self):
        employee = retire_employee(employee=self.employee, actor=self.owner)
        with self.assertRaises(ApplicationError):
            activate_employee(employee=employee, actor=self.owner)

    def test_cannot_suspend_terminated(self):
        employee = terminate_employee(employee=self.employee, actor=self.owner, termination_reason="Cause")
        with self.assertRaises(ApplicationError):
            suspend_employee(employee=employee, actor=self.owner)

    def test_historical_record_remains_readable(self):
        employee = terminate_employee(employee=self.employee, actor=self.owner, termination_reason="Cause")
        from apps.employees.models import Employee

        self.assertTrue(Employee.objects.filter(pk=employee.pk).exists())

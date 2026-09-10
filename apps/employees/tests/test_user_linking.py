from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.employees.services import link_employee_user, unlink_employee_user
from apps.roles.tests.factories import add_member, make_user

from .factories import make_employee, make_tenant_with_business


class UserLinkingTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.employee = make_employee(self.tenant, self.business, created_by=self.owner)

    def _tenant_member(self):
        user = make_user("emp_user")
        add_member(self.tenant, user, role_codes=["EMPLOYEE"])
        return user

    def test_link_user(self):
        user = self._tenant_member()
        employee = link_employee_user(employee=self.employee, user=user, tenant=self.tenant)
        self.assertEqual(employee.user_id, user.id)

    def test_unlink_user_does_not_delete_user(self):
        user = self._tenant_member()
        employee = link_employee_user(employee=self.employee, user=user, tenant=self.tenant)
        employee = unlink_employee_user(employee=employee)
        self.assertIsNone(employee.user_id)
        from apps.accounts.models import User

        self.assertTrue(User.objects.filter(pk=user.pk).exists())

    def test_wrong_tenant_user_rejected(self):
        other_tenant, other_owner, _ = make_tenant_with_business()
        with self.assertRaises(ApplicationError):
            link_employee_user(employee=self.employee, user=other_owner, tenant=self.tenant)

    def test_user_already_linked_to_another_employee_rejected(self):
        user = self._tenant_member()
        link_employee_user(employee=self.employee, user=user, tenant=self.tenant)
        other_employee = make_employee(self.tenant, self.business, first_name="Other", created_by=self.owner)
        with self.assertRaises(ApplicationError):
            link_employee_user(employee=other_employee, user=user, tenant=self.tenant)

    def test_terminating_employee_does_not_unlink_user(self):
        from apps.employees.services import terminate_employee

        user = self._tenant_member()
        employee = link_employee_user(employee=self.employee, user=user, tenant=self.tenant)
        employee = terminate_employee(employee=employee, actor=self.owner, termination_reason="Cause")
        self.assertEqual(employee.user_id, user.id)

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.employees.services import activate_job_position, deactivate_job_position, update_job_position

from .factories import make_department, make_position, make_tenant_with_business


class JobPositionServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_create_position(self):
        position = make_position(self.business, name="Cashier", code="CASH1")
        self.assertTrue(position.is_active)

    def test_position_with_department(self):
        department = make_department(self.business)
        position = make_position(self.business, department=department)
        self.assertEqual(position.department_id, department.id)

    def test_duplicate_code_within_business_rejected(self):
        make_position(self.business, code="DUPPOS")
        with self.assertRaises(ApplicationError):
            make_position(self.business, name="Other", code="duppos")

    def test_same_code_allowed_across_businesses(self):
        other_tenant, _, other_business = make_tenant_with_business()
        make_position(self.business, code="SHAREDPOS")
        position = make_position(other_business, code="SHAREDPOS")
        self.assertEqual(position.code, "SHAREDPOS")

    def test_department_must_belong_to_same_business(self):
        other_tenant, _, other_business = make_tenant_with_business()
        other_department = make_department(other_business)
        with self.assertRaises(ApplicationError):
            make_position(self.business, code="CROSSDEPT", department=other_department)

    def test_deactivate_and_reactivate(self):
        position = make_position(self.business, code="TOGGLEPOS")
        position = deactivate_job_position(position=position)
        self.assertFalse(position.is_active)
        position = activate_job_position(position=position)
        self.assertTrue(position.is_active)

    def test_update_position_department(self):
        department = make_department(self.business)
        position = make_position(self.business, code="UPDPOS")
        position = update_job_position(position=position, department=department)
        self.assertEqual(position.department_id, department.id)

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.employees.services import activate_department, deactivate_department, update_department

from .factories import make_department, make_employee, make_tenant_with_business


class DepartmentServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_create_department(self):
        department = make_department(self.business, name="Finance", code="FIN")
        self.assertTrue(department.is_active)

    def test_duplicate_code_within_business_rejected(self):
        make_department(self.business, code="DUPDEPT")
        with self.assertRaises(ApplicationError):
            make_department(self.business, name="Other", code="dupdept")

    def test_same_code_allowed_across_businesses(self):
        other_tenant, _, other_business = make_tenant_with_business()
        make_department(self.business, code="SHAREDDEPT")
        department = make_department(other_business, code="SHAREDDEPT")
        self.assertEqual(department.code, "SHAREDDEPT")

    def test_hierarchical_department(self):
        parent = make_department(self.business, name="Operations", code="OPS")
        child = make_department(self.business, name="Warehouse Ops", code="WHOPS", parent=parent)
        self.assertEqual(child.parent_id, parent.id)

    def test_cannot_use_parent_from_another_business(self):
        other_tenant, _, other_business = make_tenant_with_business()
        other_parent = make_department(other_business, code="OTHERPARENT")
        with self.assertRaises(ApplicationError):
            make_department(self.business, code="CHILD1", parent=other_parent)

    def test_cannot_set_self_as_parent(self):
        department = make_department(self.business, code="SELFPARENT")
        with self.assertRaises(ApplicationError):
            update_department(department=department, parent=department)

    def test_cannot_create_circular_hierarchy(self):
        a = make_department(self.business, name="A", code="DEPTA")
        b = make_department(self.business, name="B", code="DEPTB", parent=a)
        c = make_department(self.business, name="C", code="DEPTC", parent=b)
        with self.assertRaises(ApplicationError):
            update_department(department=a, parent=c)

    def test_manager_must_belong_to_same_business(self):
        other_tenant, other_owner, other_business = make_tenant_with_business()
        other_employee = make_employee(other_tenant, other_business, created_by=other_owner)
        with self.assertRaises(ApplicationError):
            make_department(self.business, code="MGRDEPT", manager=other_employee)

    def test_deactivate_and_reactivate(self):
        department = make_department(self.business, code="TOGGLEDEPT")
        department = deactivate_department(department=department)
        self.assertFalse(department.is_active)
        department = activate_department(department=department)
        self.assertTrue(department.is_active)

    def test_inactive_department_rejects_new_employee(self):
        department = deactivate_department(department=make_department(self.business, code="INACTIVEDEPT"))
        with self.assertRaises(ApplicationError):
            make_employee(self.tenant, self.business, department=department, created_by=self.owner)

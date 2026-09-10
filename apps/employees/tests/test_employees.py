from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.employees.services import assign_employee_branch, assign_employee_warehouse, create_employee, update_employee

from .factories import make_branch, make_department, make_employee, make_position, make_tenant_with_business, make_warehouse


class CreateEmployeeTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_employee_number_format(self):
        employee = make_employee(self.tenant, self.business, created_by=self.owner)
        self.assertRegex(employee.employee_number, r"^EMP-\d{4}-\d{6}$")

    def test_defaults_to_active(self):
        employee = make_employee(self.tenant, self.business, created_by=self.owner)
        self.assertEqual(employee.employment_status, "active")
        self.assertTrue(employee.is_active)

    def test_display_name_defaults_to_full_name(self):
        employee = make_employee(self.tenant, self.business, first_name="John", last_name="Smith", created_by=self.owner)
        self.assertEqual(employee.display_name, "John Smith")

    def test_explicit_display_name_kept(self):
        employee = make_employee(self.tenant, self.business, first_name="John", last_name="Smith", display_name="Johnny", created_by=self.owner)
        self.assertEqual(employee.display_name, "Johnny")

    def test_cross_tenant_business_rejected(self):
        other_tenant, _, _ = make_tenant_with_business()
        with self.assertRaises(ApplicationError):
            create_employee(tenant=other_tenant, business=self.business, first_name="A", last_name="B", hire_date="2026-01-01")

    def test_cross_tenant_department_rejected(self):
        other_tenant, _, other_business = make_tenant_with_business()
        other_department = make_department(other_business)
        with self.assertRaises(ApplicationError):
            make_employee(self.tenant, self.business, department=other_department, created_by=self.owner)

    def test_cross_tenant_position_rejected(self):
        other_tenant, _, other_business = make_tenant_with_business()
        other_position = make_position(other_business)
        with self.assertRaises(ApplicationError):
            make_employee(self.tenant, self.business, position=other_position, created_by=self.owner)


class BranchWarehouseAssignmentTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_branch_assignment(self):
        branch = make_branch(self.business)
        employee = make_employee(self.tenant, self.business, branch=branch, created_by=self.owner)
        self.assertEqual(employee.branch_id, branch.id)

    def test_warehouse_assignment(self):
        branch = make_branch(self.business)
        warehouse = make_warehouse(self.business, branch=branch)
        employee = make_employee(self.tenant, self.business, branch=branch, warehouse=warehouse, created_by=self.owner)
        self.assertEqual(employee.warehouse_id, warehouse.id)

    def test_branch_from_another_business_rejected(self):
        other_tenant, _, other_business = make_tenant_with_business()
        other_branch = make_branch(other_business)
        with self.assertRaises(ApplicationError):
            make_employee(self.tenant, self.business, branch=other_branch, created_by=self.owner)

    def test_warehouse_from_another_business_rejected(self):
        other_tenant, _, other_business = make_tenant_with_business()
        other_warehouse = make_warehouse(other_business)
        with self.assertRaises(ApplicationError):
            make_employee(self.tenant, self.business, warehouse=other_warehouse, created_by=self.owner)

    def test_warehouse_belonging_to_different_branch_rejected(self):
        branch_a = make_branch(self.business, name="Branch A")
        branch_b = make_branch(self.business, name="Branch B")
        warehouse_b = make_warehouse(self.business, branch=branch_b)
        with self.assertRaises(ApplicationError):
            make_employee(self.tenant, self.business, branch=branch_a, warehouse=warehouse_b, created_by=self.owner)

    def test_inactive_branch_rejected(self):
        from apps.branches.services import BranchService

        branch = make_branch(self.business)
        BranchService.deactivate_branch(branch=branch)
        with self.assertRaises(ApplicationError):
            make_employee(self.tenant, self.business, branch=branch, created_by=self.owner)

    def test_assign_employee_branch_service(self):
        employee = make_employee(self.tenant, self.business, created_by=self.owner)
        branch = make_branch(self.business)
        employee = assign_employee_branch(employee=employee, tenant=self.tenant, branch=branch)
        self.assertEqual(employee.branch_id, branch.id)

    def test_assign_employee_warehouse_service(self):
        employee = make_employee(self.tenant, self.business, created_by=self.owner)
        warehouse = make_warehouse(self.business)
        employee = assign_employee_warehouse(employee=employee, tenant=self.tenant, warehouse=warehouse)
        self.assertEqual(employee.warehouse_id, warehouse.id)


class ManagerHierarchyTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_valid_manager_assignment(self):
        manager = make_employee(self.tenant, self.business, first_name="Manager", created_by=self.owner)
        employee = make_employee(self.tenant, self.business, manager=manager, created_by=self.owner)
        self.assertEqual(employee.manager_id, manager.id)

    def test_self_manager_rejected(self):
        employee = make_employee(self.tenant, self.business, created_by=self.owner)
        with self.assertRaises(ApplicationError):
            update_employee(employee=employee, tenant=self.tenant, manager=employee)

    def test_circular_hierarchy_rejected(self):
        a = make_employee(self.tenant, self.business, first_name="A", created_by=self.owner)
        b = make_employee(self.tenant, self.business, first_name="B", manager=a, created_by=self.owner)
        c = make_employee(self.tenant, self.business, first_name="C", manager=b, created_by=self.owner)
        # A -> B -> C, now try C as A's manager: A -> C -> B -> A would be a cycle.
        with self.assertRaises(ApplicationError):
            update_employee(employee=a, tenant=self.tenant, manager=c)

    def test_cross_tenant_manager_rejected(self):
        other_tenant, other_owner, other_business = make_tenant_with_business()
        other_manager = make_employee(other_tenant, other_business, created_by=other_owner)
        with self.assertRaises(ApplicationError):
            make_employee(self.tenant, self.business, manager=other_manager, created_by=self.owner)


class UpdateEmployeeTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.employee = make_employee(self.tenant, self.business, created_by=self.owner)

    def test_update_basic_fields(self):
        employee = update_employee(employee=self.employee, tenant=self.tenant, phone="555-1234")
        self.assertEqual(employee.phone, "555-1234")

    def test_employment_status_not_settable_via_update(self):
        """update_employee() has no employment_status parameter path at
        all at the view layer — verified here that even calling the
        service directly with the field present doesn't silently work
        around the lifecycle (Django's setattr would still apply it, so
        this documents the real guard lives in the view/serializer not
        accepting the field)."""
        from apps.employees.serializers import EmployeeUpdateSerializer

        serializer = EmployeeUpdateSerializer(data={"employment_status": "terminated"})
        serializer.is_valid()
        self.assertNotIn("employment_status", serializer.validated_data)

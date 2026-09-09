"""Phase 13 spec section 6, 50 — POSRegister CRUD, uniqueness, ownership, lifecycle."""

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.pos.services import activate_register, create_register, deactivate_register, update_register

from .factories import make_branch, make_business, make_tenant_with_owner_and_business, make_tenant_with_register, make_warehouse


class POSRegisterTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.branch, self.warehouse, self.register = make_tenant_with_register()

    def test_create_register(self):
        self.assertTrue(self.register.is_active)
        self.assertEqual(self.register.code, "REG-01")

    def test_duplicate_code_rejected(self):
        with self.assertRaises(ApplicationError):
            create_register(business=self.business, branch=self.branch, warehouse=self.warehouse, name="Register 2", code="reg-01")

    def test_branch_must_belong_to_business(self):
        other_tenant, _, other_business = make_tenant_with_owner_and_business()
        foreign_branch = make_branch(other_business)
        with self.assertRaises(ApplicationError):
            create_register(business=self.business, branch=foreign_branch, warehouse=self.warehouse, name="X", code="X1")

    def test_warehouse_must_belong_to_business(self):
        other_tenant, _, other_business = make_tenant_with_owner_and_business()
        foreign_warehouse = make_warehouse(other_business)
        with self.assertRaises(ApplicationError):
            create_register(business=self.business, branch=self.branch, warehouse=foreign_warehouse, name="X", code="X2")

    def test_update_register(self):
        updated = update_register(register=self.register, name="Front Desk")
        self.assertEqual(updated.name, "Front Desk")

    def test_deactivate_and_reactivate(self):
        deactivated = deactivate_register(register=self.register)
        self.assertFalse(deactivated.is_active)
        reactivated = activate_register(register=deactivated)
        self.assertTrue(reactivated.is_active)

from django.db import IntegrityError, transaction
from django.test import TestCase

from apps.roles.models import Permission, PermissionAction, Role

from .factories import make_tenant


class PermissionModelTests(TestCase):
    def test_code_is_derived_from_module_resource_action(self):
        perm = Permission.objects.create(
            module="widgets", resource="widget", action=PermissionAction.VIEW, name="View Widgets"
        )
        self.assertEqual(perm.code, "widgets.widget.view")

    def test_code_is_unique(self):
        Permission.objects.create(module="widgets", resource="widget", action=PermissionAction.VIEW, name="a")
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Permission.objects.create(module="widgets", resource="widget", action=PermissionAction.VIEW, name="b")


class RoleModelTests(TestCase):
    def test_two_system_roles_cannot_share_a_code(self):
        Role.objects.create(tenant=None, name="A", code="dup_code", is_system=True)
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Role.objects.create(tenant=None, name="B", code="dup_code", is_system=True)

    def test_two_tenants_can_have_roles_with_the_same_code(self):
        tenant_a = make_tenant()
        tenant_b = make_tenant()
        Role.objects.create(tenant=tenant_a, name="Senior Cashier", code="senior_cashier")
        # Must NOT raise — different tenants, same code is fine.
        Role.objects.create(tenant=tenant_b, name="Senior Cashier", code="senior_cashier")
        self.assertEqual(Role.objects.filter(code="senior_cashier").count(), 2)

    def test_one_tenant_cannot_have_two_roles_with_the_same_code(self):
        tenant = make_tenant()
        Role.objects.create(tenant=tenant, name="Senior Cashier", code="senior_cashier")
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Role.objects.create(tenant=tenant, name="Another", code="senior_cashier")

    def test_seeded_system_roles_exist(self):
        expected = {
            "SUPER_ADMIN",
            "STORE_OWNER",
            "STORE_MANAGER",
            "INVENTORY_MANAGER",
            "SALES_MANAGER",
            "CASHIER",
            "ACCOUNTANT",
            "EMPLOYEE",
        }
        codes = set(Role.objects.filter(tenant=None, is_system=True).values_list("code", flat=True))
        self.assertEqual(codes, expected)

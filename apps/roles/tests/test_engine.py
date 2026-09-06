"""
apps.roles.engine — the pure "what can this user do in this tenant"
function every permission check ultimately calls.
"""

from django.test import TestCase

from apps.roles.engine import get_effective_permissions, has_permission
from apps.roles.models import Role
from apps.tenants.models import MembershipStatus

from .factories import add_member, make_superuser, make_tenant, make_user


class EffectivePermissionsTests(TestCase):
    def setUp(self):
        self.owner = make_user("engine_owner")
        self.tenant = make_tenant(owner=self.owner)  # owner gets Phase 02's plain "owner" field, no RBAC role yet

    def test_no_membership_yields_no_permissions(self):
        stranger = make_user("engine_stranger")
        self.assertEqual(get_effective_permissions(stranger, self.tenant), set())
        self.assertFalse(has_permission(stranger, self.tenant, "products.product.view"))

    def test_cashier_role_grants_its_catalog_permissions(self):
        cashier = make_user("engine_cashier")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        perms = get_effective_permissions(cashier, self.tenant)
        self.assertIn("pos.sale.create", perms)
        self.assertIn("products.product.view", perms)

    def test_cashier_does_not_get_owner_only_permissions(self):
        cashier = make_user("engine_cashier2")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.assertFalse(has_permission(cashier, self.tenant, "roles.role.delete"))
        self.assertFalse(has_permission(cashier, self.tenant, "employees.employee.delete"))

    def test_store_owner_gets_everything_except_platform(self):
        owner_user = make_user("engine_owner2")
        add_member(self.tenant, owner_user, role_codes=["STORE_OWNER"])
        self.assertTrue(has_permission(owner_user, self.tenant, "products.product.delete"))
        self.assertFalse(has_permission(owner_user, self.tenant, "platform.tenant.manage"))

    def test_multiple_roles_union_permissions(self):
        user = make_user("engine_multi")
        add_member(self.tenant, user, role_codes=["SALES_MANAGER", "INVENTORY_MANAGER"])
        perms = get_effective_permissions(user, self.tenant)
        self.assertIn("sales.order.create", perms)  # from SALES_MANAGER
        self.assertIn("inventory.stock.adjust", perms)  # from INVENTORY_MANAGER

    def test_inactive_role_grants_nothing(self):
        user = make_user("engine_inactive_role")
        membership = add_member(self.tenant, user, role_codes=["CASHIER"])
        role = Role.objects.get(code="CASHIER", tenant__isnull=True)
        role.is_active = False
        role.save(update_fields=["is_active"])
        self.assertEqual(get_effective_permissions(user, self.tenant), set())
        role.is_active = True
        role.save(update_fields=["is_active"])

    def test_suspended_membership_grants_nothing_even_with_a_role(self):
        user = make_user("engine_suspended")
        membership = add_member(self.tenant, user, role_codes=["STORE_OWNER"])
        membership.status = MembershipStatus.SUSPENDED
        membership.save(update_fields=["status"])
        self.assertEqual(get_effective_permissions(user, self.tenant), set())

    def test_role_from_a_different_tenant_membership_does_not_leak_in(self):
        other_tenant = make_tenant()
        user = make_user("engine_cross_tenant")
        add_member(self.tenant, user, role_codes=["CASHIER"])
        add_member(other_tenant, user, role_codes=["STORE_OWNER"])

        self.assertFalse(has_permission(user, self.tenant, "products.product.delete"))  # STORE_OWNER perm, wrong tenant
        self.assertTrue(has_permission(user, other_tenant, "products.product.delete"))

    def test_superuser_has_every_permission_without_any_membership(self):
        admin = make_superuser()
        self.assertTrue(has_permission(admin, self.tenant, "platform.tenant.manage"))
        self.assertIn("products.product.delete", get_effective_permissions(admin, self.tenant))

    def test_none_tenant_or_unauthenticated_yields_no_permissions(self):
        from django.contrib.auth.models import AnonymousUser

        self.assertEqual(get_effective_permissions(self.owner, None), set())
        self.assertEqual(get_effective_permissions(AnonymousUser(), self.tenant), set())

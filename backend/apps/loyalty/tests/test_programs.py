from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.loyalty.services import activate_loyalty_program, create_loyalty_program, deactivate_loyalty_program, delete_loyalty_program, update_loyalty_program

from .factories import make_loyalty_program, make_tenant_with_business


class LoyaltyProgramTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_create_program(self):
        program = make_loyalty_program(self.tenant, self.business)
        self.assertTrue(program.is_active)
        self.assertEqual(program.points_name, "Points")
        self.assertEqual(program.code, "TESTREWARDS")

    def test_code_normalized_uppercase(self):
        program = make_loyalty_program(self.tenant, self.business, code="my-code")
        self.assertEqual(program.code, "MY-CODE")

    def test_duplicate_code_rejected_case_insensitive(self):
        make_loyalty_program(self.tenant, self.business, code="DUPCODE")
        with self.assertRaises(Exception):
            make_loyalty_program(self.tenant, self.business, code="dupcode", name="Other")

    def test_wrong_business_rejected(self):
        from apps.warehouses.tests.factories import make_tenant_with_owner_and_business

        _t2, _o2, other_business = make_tenant_with_owner_and_business()
        with self.assertRaises(ApplicationError):
            create_loyalty_program(tenant=self.tenant, business=other_business, name="X", code="X1", currency="NPR")

    def test_expiry_requires_days(self):
        with self.assertRaises(ApplicationError):
            make_loyalty_program(self.tenant, self.business, points_expiry_enabled=True)
        program = make_loyalty_program(self.tenant, self.business, points_expiry_enabled=True, points_expiry_days=365)
        self.assertEqual(program.points_expiry_days, 365)

    def test_activate_deactivate(self):
        program = make_loyalty_program(self.tenant, self.business)
        deactivate_loyalty_program(program=program, actor=self.owner)
        program.refresh_from_db()
        self.assertFalse(program.is_active)
        activate_loyalty_program(program=program, actor=self.owner)
        program.refresh_from_db()
        self.assertTrue(program.is_active)

    def test_update_program(self):
        program = make_loyalty_program(self.tenant, self.business)
        update_loyalty_program(program=program, points_per_currency_unit=Decimal("2"), updated_by=self.owner)
        program.refresh_from_db()
        self.assertEqual(program.points_per_currency_unit, Decimal("2"))

    def test_delete_blocked_once_enrolled(self):
        from .factories import make_customer, make_loyalty_account

        program = make_loyalty_program(self.tenant, self.business)
        customer = make_customer(self.tenant)
        make_loyalty_account(self.tenant, self.business, customer, program)
        with self.assertRaises(ApplicationError):
            delete_loyalty_program(program=program)

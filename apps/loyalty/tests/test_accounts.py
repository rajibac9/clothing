from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.loyalty.models import LoyaltyAccountStatus
from apps.loyalty.services import close_loyalty_account, enroll_customer, reactivate_loyalty_account, suspend_loyalty_account

from .factories import make_customer, make_loyalty_account, make_loyalty_program, make_tenant_with_business


class LoyaltyAccountTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.program = make_loyalty_program(self.tenant, self.business)
        self.customer = make_customer(self.tenant)

    def test_enroll_customer(self):
        account = make_loyalty_account(self.tenant, self.business, self.customer, self.program)
        self.assertTrue(account.account_number.startswith("LOY-"))
        self.assertEqual(account.status, LoyaltyAccountStatus.ACTIVE)
        self.assertEqual(account.points_balance, 0)

    def test_duplicate_enrollment_rejected(self):
        make_loyalty_account(self.tenant, self.business, self.customer, self.program)
        with self.assertRaises(ApplicationError):
            enroll_customer(tenant=self.tenant, business=self.business, customer=self.customer, program=self.program)

    def test_two_accounts_get_different_numbers(self):
        customer2 = make_customer(self.tenant, first_name="Second")
        a1 = make_loyalty_account(self.tenant, self.business, self.customer, self.program)
        a2 = make_loyalty_account(self.tenant, self.business, customer2, self.program)
        self.assertNotEqual(a1.account_number, a2.account_number)

    def test_enroll_inactive_program_rejected(self):
        from apps.loyalty.services import deactivate_loyalty_program

        deactivate_loyalty_program(program=self.program, actor=self.owner)
        with self.assertRaises(ApplicationError):
            enroll_customer(tenant=self.tenant, business=self.business, customer=self.customer, program=self.program)

    def test_cross_tenant_customer_rejected(self):
        from apps.warehouses.tests.factories import make_tenant_with_owner_and_business

        _t2, _o2, business2 = make_tenant_with_owner_and_business()
        other_customer = make_customer(_t2)
        with self.assertRaises(ApplicationError):
            enroll_customer(tenant=self.tenant, business=self.business, customer=other_customer, program=self.program)

    def test_suspend_reactivate_close_lifecycle(self):
        account = make_loyalty_account(self.tenant, self.business, self.customer, self.program)
        suspend_loyalty_account(account=account, actor=self.owner)
        account.refresh_from_db()
        self.assertEqual(account.status, LoyaltyAccountStatus.SUSPENDED)

        reactivate_loyalty_account(account=account, actor=self.owner)
        account.refresh_from_db()
        self.assertEqual(account.status, LoyaltyAccountStatus.ACTIVE)

        close_loyalty_account(account=account, actor=self.owner)
        account.refresh_from_db()
        self.assertEqual(account.status, LoyaltyAccountStatus.CLOSED)

    def test_closed_account_is_terminal(self):
        account = make_loyalty_account(self.tenant, self.business, self.customer, self.program)
        close_loyalty_account(account=account, actor=self.owner)
        with self.assertRaises(ApplicationError):
            reactivate_loyalty_account(account=account, actor=self.owner)
        with self.assertRaises(ApplicationError):
            suspend_loyalty_account(account=account, actor=self.owner)

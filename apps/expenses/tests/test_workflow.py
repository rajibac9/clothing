from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.expenses.models import ExpenseStatus
from apps.expenses.services import (
    approve_expense,
    cancel_expense,
    create_expense,
    pay_expense,
    reject_expense,
    submit_expense,
    update_expense,
)
from apps.roles.tests.factories import add_member, make_user

from .factories import make_category, make_expense, make_tenant_with_business, system_cash_method


class ExpenseWorkflowTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.category = make_category(self.tenant)
        self.expense = make_expense(self.tenant, self.business, category=self.category, created_by=self.owner)

    def _approver(self):
        approver = make_user("expense_approver")
        add_member(self.tenant, approver, role_codes=["ACCOUNTANT"])
        return approver

    def test_full_happy_path(self):
        expense = submit_expense(expense=self.expense, actor=self.owner)
        self.assertEqual(expense.status, ExpenseStatus.SUBMITTED)

        expense = approve_expense(expense=expense, actor=self._approver(), tenant=self.tenant)
        self.assertEqual(expense.status, ExpenseStatus.APPROVED)

        expense = pay_expense(expense=expense, actor=self.owner, payment_method=system_cash_method(), payment_reference="CHK-001")
        self.assertEqual(expense.status, ExpenseStatus.PAID)
        self.assertIsNotNone(expense.paid_at)
        self.assertEqual(expense.payment_reference, "CHK-001")

    def test_reject_then_resubmit(self):
        expense = submit_expense(expense=self.expense, actor=self.owner)
        expense = reject_expense(expense=expense, actor=self._approver(), rejection_reason="Missing receipt")
        self.assertEqual(expense.status, ExpenseStatus.REJECTED)

        expense = submit_expense(expense=expense, actor=self.owner)
        self.assertEqual(expense.status, ExpenseStatus.SUBMITTED)

    def test_reject_requires_reason(self):
        expense = submit_expense(expense=self.expense, actor=self.owner)
        with self.assertRaises(ApplicationError):
            reject_expense(expense=expense, actor=self._approver(), rejection_reason="")

    def test_cannot_skip_states(self):
        with self.assertRaises(ApplicationError):
            approve_expense(expense=self.expense, actor=self._approver(), tenant=self.tenant)

    def test_cannot_pay_before_approval(self):
        expense = submit_expense(expense=self.expense, actor=self.owner)
        with self.assertRaises(ApplicationError):
            pay_expense(expense=expense, actor=self.owner)

    def test_cancel_from_draft(self):
        expense = cancel_expense(expense=self.expense, actor=self.owner)
        self.assertEqual(expense.status, ExpenseStatus.CANCELLED)

    def test_cancel_from_approved(self):
        expense = submit_expense(expense=self.expense, actor=self.owner)
        expense = approve_expense(expense=expense, actor=self._approver(), tenant=self.tenant)
        expense = cancel_expense(expense=expense, actor=self.owner)
        self.assertEqual(expense.status, ExpenseStatus.CANCELLED)

    def test_cannot_cancel_after_paid(self):
        expense = submit_expense(expense=self.expense, actor=self.owner)
        expense = approve_expense(expense=expense, actor=self._approver(), tenant=self.tenant)
        expense = pay_expense(expense=expense, actor=self.owner)
        with self.assertRaises(ApplicationError):
            cancel_expense(expense=expense, actor=self.owner)

    def test_paid_is_terminal(self):
        expense = submit_expense(expense=self.expense, actor=self.owner)
        expense = approve_expense(expense=expense, actor=self._approver(), tenant=self.tenant)
        expense = pay_expense(expense=expense, actor=self.owner)
        with self.assertRaises(ApplicationError):
            submit_expense(expense=expense, actor=self.owner)

    def test_financial_fields_locked_once_submitted(self):
        expense = submit_expense(expense=self.expense, actor=self.owner)
        with self.assertRaises(ApplicationError):
            update_expense(expense=expense, tenant=self.tenant, subtotal=Decimal("999"))

    def test_notes_still_editable_after_paid(self):
        expense = submit_expense(expense=self.expense, actor=self.owner)
        expense = approve_expense(expense=expense, actor=self._approver(), tenant=self.tenant)
        expense = pay_expense(expense=expense, actor=self.owner)
        expense = update_expense(expense=expense, tenant=self.tenant, notes="paid via check #001")
        self.assertEqual(expense.notes, "paid via check #001")


class SelfApprovalTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.category = make_category(self.tenant)

    def _submitter_without_approve_own(self):
        user = make_user("expense_submitter")
        add_member(self.tenant, user, role_codes=["STORE_MANAGER"])  # has .approve, not .approve_own
        return user

    def test_creator_cannot_approve_own_expense_by_default(self):
        submitter = self._submitter_without_approve_own()
        expense = make_expense(self.tenant, self.business, category=self.category, created_by=submitter)
        expense = submit_expense(expense=expense, actor=submitter)
        with self.assertRaises(ApplicationError):
            approve_expense(expense=expense, actor=submitter, tenant=self.tenant)

    def test_different_approver_can_approve(self):
        submitter = self._submitter_without_approve_own()
        approver = make_user("expense_other_approver")
        add_member(self.tenant, approver, role_codes=["STORE_MANAGER"])
        expense = make_expense(self.tenant, self.business, category=self.category, created_by=submitter)
        expense = submit_expense(expense=expense, actor=submitter)
        expense = approve_expense(expense=expense, actor=approver, tenant=self.tenant)
        self.assertEqual(expense.status, ExpenseStatus.APPROVED)

    def test_approve_own_permission_allows_self_approval(self):
        user = make_user("expense_self_approver")
        add_member(self.tenant, user, role_codes=["ACCOUNTANT"])  # ACCOUNTANT has .approve_own
        expense = make_expense(self.tenant, self.business, category=self.category, created_by=user)
        expense = submit_expense(expense=expense, actor=user)
        expense = approve_expense(expense=expense, actor=user, tenant=self.tenant)
        self.assertEqual(expense.status, ExpenseStatus.APPROVED)

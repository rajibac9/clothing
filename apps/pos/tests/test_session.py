"""Phase 13 spec sections 7-8, 10, 30 — session opening/closing, cash calculation."""

from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.pos.services import calculate_expected_cash, close_session, deactivate_register, open_session, record_cash_in, record_cash_out

from .factories import make_session, make_tenant_with_register


class SessionOpeningTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.branch, self.warehouse, self.register = make_tenant_with_register()

    def test_open_session(self):
        session = make_session(self.tenant, self.register, self.owner, opening_cash=Decimal("200"))
        self.assertEqual(session.status, "open")
        self.assertEqual(session.opening_cash, Decimal("200.0000"))

    def test_cannot_open_second_session_on_same_register(self):
        make_session(self.tenant, self.register, self.owner)
        with self.assertRaises(ApplicationError):
            make_session(self.tenant, self.register, self.owner)

    def test_cannot_open_on_inactive_register(self):
        deactivate_register(register=self.register)
        with self.assertRaises(ApplicationError):
            make_session(self.tenant, self.register, self.owner)

    def test_negative_opening_cash_rejected(self):
        with self.assertRaises(ApplicationError):
            open_session(tenant=self.tenant, register=self.register, cashier=self.owner, opening_cash=Decimal("-1"))

    def test_cross_tenant_register_rejected(self):
        other_tenant, other_owner, _, _, _, _ = make_tenant_with_register()
        with self.assertRaises(ApplicationError):
            open_session(tenant=other_tenant, register=self.register, cashier=other_owner, opening_cash=Decimal("0"))


class SessionClosingTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.branch, self.warehouse, self.register = make_tenant_with_register()
        self.session = make_session(self.tenant, self.register, self.owner, opening_cash=Decimal("200"))

    def test_expected_cash_with_no_activity_equals_opening(self):
        self.assertEqual(calculate_expected_cash(session=self.session), Decimal("200.0000"))

    def test_cash_in_and_out_affect_expected_cash(self):
        record_cash_in(session=self.session, amount=Decimal("50"))
        record_cash_out(session=self.session, amount=Decimal("30"))
        self.assertEqual(calculate_expected_cash(session=self.session), Decimal("220.0000"))

    def test_close_session_computes_difference(self):
        record_cash_in(session=self.session, amount=Decimal("50"))
        closed = close_session(session=self.session, closing_cash=Decimal("240"), closed_by=self.owner)
        self.assertEqual(closed.status, "closed")
        self.assertEqual(closed.expected_cash, Decimal("250.0000"))
        self.assertEqual(closed.cash_difference, Decimal("-10.0000"))

    def test_cannot_close_twice(self):
        close_session(session=self.session, closing_cash=Decimal("200"))
        with self.assertRaises(ApplicationError):
            close_session(session=self.session, closing_cash=Decimal("200"))

    def test_closed_session_rejects_new_cash_movement(self):
        close_session(session=self.session, closing_cash=Decimal("200"))
        with self.assertRaises(ApplicationError):
            record_cash_in(session=self.session, amount=Decimal("10"))

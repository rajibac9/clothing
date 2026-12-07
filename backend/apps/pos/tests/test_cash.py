"""Phase 13 spec section 9 — CashMovement recording, validation, immutability."""

from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.pos.services import record_cash_in, record_cash_out

from .factories import make_session, make_tenant_with_register


class CashMovementTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.branch, self.warehouse, self.register = make_tenant_with_register()
        self.session = make_session(self.tenant, self.register, self.owner)

    def test_cash_in(self):
        movement = record_cash_in(session=self.session, amount=Decimal("50"), reason="Change fund top-up", created_by=self.owner)
        self.assertEqual(movement.movement_type, "cash_in")
        self.assertEqual(movement.amount, Decimal("50.0000"))

    def test_cash_out(self):
        movement = record_cash_out(session=self.session, amount=Decimal("20"), reason="Petty cash")
        self.assertEqual(movement.movement_type, "cash_out")

    def test_zero_amount_rejected(self):
        with self.assertRaises(ApplicationError):
            record_cash_in(session=self.session, amount=Decimal("0"))

    def test_negative_amount_rejected(self):
        with self.assertRaises(ApplicationError):
            record_cash_out(session=self.session, amount=Decimal("-5"))

    def test_movement_is_immutable(self):
        movement = record_cash_in(session=self.session, amount=Decimal("10"))
        movement.amount = Decimal("999")
        with self.assertRaises(ApplicationError):
            movement.save()

    def test_movement_cannot_be_deleted(self):
        movement = record_cash_in(session=self.session, amount=Decimal("10"))
        with self.assertRaises(ApplicationError):
            movement.delete()

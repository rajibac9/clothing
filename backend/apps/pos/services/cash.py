"""
CashMovement service layer (Phase 13 spec section 9). The session is
locked before recording a movement — not because the movement itself
races with anything else structurally, but so a movement can never be
recorded against a session that a concurrent `close_session()` call is
simultaneously finalizing (spec: "session must be OPEN for new
movements").
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import CashMovement, CashMovementType, POSSession, POSSessionStatus

logger = logging.getLogger("erpfornepal.pos")


@transaction.atomic
def _record_cash_movement(*, session, movement_type, amount, reason="", reference="", created_by=None):
    session = POSSession.objects.select_for_update().get(pk=session.pk)
    if session.status != POSSessionStatus.OPEN:
        raise ApplicationError("Cannot record a cash movement on a closed session.")
    if amount <= 0:
        raise ApplicationError("Cash movement amount must be greater than zero.")

    movement = CashMovement(
        session=session, movement_type=movement_type, amount=amount, reason=reason, reference=reference, created_by=created_by
    )
    movement.full_clean()
    movement.save()
    logger.info("pos.cash_movement_recorded", extra={"session_id": session.pk, "movement_type": movement_type, "amount": str(amount)})
    return movement


def record_cash_in(*, session, amount, reason="", reference="", created_by=None):
    return _record_cash_movement(
        session=session, movement_type=CashMovementType.CASH_IN, amount=amount, reason=reason, reference=reference, created_by=created_by
    )


def record_cash_out(*, session, amount, reason="", reference="", created_by=None):
    return _record_cash_movement(
        session=session, movement_type=CashMovementType.CASH_OUT, amount=amount, reason=reason, reference=reference, created_by=created_by
    )

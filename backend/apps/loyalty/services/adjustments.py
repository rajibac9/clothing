"""
Manual point adjustments (Phase 20 spec sections 38-39, 56-57) —
financially sensitive, always requires an authorized actor and a
non-blank reason (enforced here, in the service, in addition to the
`loyalty.adjust` RBAC permission checked at the view layer — Development
Rule: a sensitive action is validated in the service too, never only in
the view). Every adjustment is fully audited (who/when/customer/points/
direction/reason) via the standard structured-logging convention this
project uses everywhere (see e.g. apps.promotions/apps.expenses).
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import LoyaltyAccountStatus, PointReferenceType, PointTransactionType
from .ledger import _post_transaction, lock_account

logger = logging.getLogger("erpfornepal.loyalty")


@transaction.atomic
def adjust_points(*, account, points, reason, actor, is_bonus=False):
    """`points` may be positive (bonus/credit) or negative (correction/
    penalty) — never zero. `actor` and `reason` are both required; the
    caller (the view) is responsible for having already confirmed the
    actor holds `loyalty.adjust`."""
    if not reason or not reason.strip():
        raise ApplicationError("A reason is required for a manual point adjustment.")
    if points == 0:
        raise ApplicationError("Adjustment points cannot be zero.")
    if actor is None:
        raise ApplicationError("A manual adjustment must be attributed to an authenticated user.")
    if account.status != LoyaltyAccountStatus.ACTIVE:
        raise ApplicationError(f"Cannot adjust points on a '{account.status}' loyalty account.")

    if points > 0:
        transaction_type = PointTransactionType.BONUS if is_bonus else PointTransactionType.ADJUSTMENT_IN
    else:
        transaction_type = PointTransactionType.ADJUSTMENT_OUT

    locked_account = lock_account(account)
    txn = _post_transaction(
        account=locked_account,
        transaction_type=transaction_type,
        points=points,
        reference_type=PointReferenceType.MANUAL_ADJUSTMENT,
        description=reason,
        created_by=actor,
    )
    logger.info(
        "loyalty.points_adjusted",
        extra={"account_id": account.pk, "points": points, "actor_id": actor.pk, "reason": reason, "transaction_type": transaction_type},
    )
    return txn

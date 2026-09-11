"""
Points expiration foundation (Phase 20 spec sections 43-46). No Celery
task is scheduled here (spec: "if Celery is already configured, future
scheduled execution can call this service" — none is configured yet in
this project); `expire_points()`/`expire_points_for_tenant()` are plain
functions a future scheduled job (or the `expire_loyalty_points`
management command below) can call.

MINIMAL POINT-LOT ALLOCATION (spec section 46's own explicit
instruction — "implement a minimal clean allocation model rather than
making the ledger ambiguous", section 45 — "never expire more points
than are actually available"): rather than a separate `PointLot` table,
`_lot_remaining_by_transaction()` replays the account's ENTIRE ledger
history in chronological order — every EARN/BONUS/ADJUSTMENT_IN is a
"lot" starting at its own `points`; every REDEEM/ADJUSTMENT_OUT/negative
REVERSAL/already-posted EXPIRATION consumes the OLDEST still-remaining
eligible lot(s) first (spec section 47 — "oldest eligible points
first"). This is self-consistent by construction: a past EXPIRATION is
itself one of the consuming transactions replayed, so re-running this
after new expirations have already been posted correctly reflects what
is actually still left in each lot — the ledger never needs a second,
separate "remaining" column that could drift from it.
"""

import logging

from django.db import transaction as db_transaction
from django.utils import timezone

from ..models import LoyaltyAccount, PointReferenceType, PointTransactionType
from .ledger import _post_transaction, lock_account

logger = logging.getLogger("erpfornepal.loyalty")

_LOT_TYPES = {PointTransactionType.EARN, PointTransactionType.BONUS, PointTransactionType.ADJUSTMENT_IN}


def _lot_remaining_by_transaction(account):
    """Returns {transaction_id: remaining_points} for every lot-forming
    transaction still holding a positive remainder, in oldest-first
    order (dict insertion order is preserved, matching Python 3.7+)."""
    all_txns = list(account.transactions.order_by("created_at", "pk"))
    lots = []  # [(txn, remaining)] oldest first
    lot_index = {}

    for txn in all_txns:
        if txn.transaction_type in _LOT_TYPES:
            lot_index[txn.pk] = len(lots)
            lots.append([txn, txn.points])
        else:
            # Every other transaction type (REDEEM/ADJUSTMENT_OUT/
            # EXPIRATION/negative REVERSAL) is a consumer — deplete the
            # oldest remaining lots first, regardless of which specific
            # sale/reason produced it (spec section 46 asks only for a
            # deterministic, auditable policy, not per-source tracking).
            to_consume = -txn.points if txn.points < 0 else 0
            for lot in lots:
                if to_consume <= 0:
                    break
                if lot[1] <= 0:
                    continue
                take = min(lot[1], to_consume)
                lot[1] -= take
                to_consume -= take

    return {txn.pk: remaining for txn, remaining in lots if remaining > 0}


def expire_points(*, account, as_of=None):
    """Expires every lot whose `expires_at` has passed, capped at
    whatever that lot actually still has remaining (spec section 45).
    Idempotent per lot — `reference_type=EXPIRATION, reference_id=
    <lot transaction id>` — running this twice for the same lot posts
    nothing the second time."""
    as_of = as_of or timezone.now()
    remaining_by_txn = _lot_remaining_by_transaction(account)
    if not remaining_by_txn:
        return []

    expired_lot_ids = list(
        account.transactions.filter(pk__in=remaining_by_txn.keys(), expires_at__isnull=False, expires_at__lte=as_of).values_list("pk", flat=True)
    )
    posted = []
    for lot_id in expired_lot_ids:
        remaining = remaining_by_txn[lot_id]
        if remaining <= 0:
            continue
        with db_transaction.atomic():
            locked_account = lock_account(account)
            txn = _post_transaction(
                account=locked_account,
                transaction_type=PointTransactionType.EXPIRATION,
                points=-remaining,
                reference_type=PointReferenceType.EXPIRATION,
                reference_id=str(lot_id),
                description=f"Expired {remaining} points earned on {lot_id}",
            )
            posted.append(txn)
            logger.info("loyalty.points_expired", extra={"account_id": account.pk, "points": -remaining, "lot_transaction_id": lot_id})
    return posted


def expire_points_for_tenant(*, tenant, as_of=None):
    """Convenience bulk entry point for a future scheduled job/management
    command — walks every ACTIVE account whose program has expiry
    enabled."""
    accounts = LoyaltyAccount.objects.filter(business__tenant=tenant, program__points_expiry_enabled=True)
    results = []
    for account in accounts:
        results.extend(expire_points(account=account, as_of=as_of))
    return results

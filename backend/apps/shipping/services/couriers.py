"""The couriers themselves: their branch lists, and asking for a pickup."""

import logging
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from ..couriers import COURIERS, CourierRefused, CourierUnsure, courier_for
from ..models import CourierBranch, ShopCourier
from . import places
from .parcels import _must_be_live

logger = logging.getLogger("erpfornepal.shipping")

REFRESH_EVERY = timedelta(hours=24)
RETRY_AFTER = timedelta(hours=1)
PICKUP_PAUSE = timedelta(hours=1)
_tried = {}  # when each courier was last asked, so a courier that is down isn't asked every three seconds


def refresh_branches(code, now=None):
    now = now or timezone.now()
    rows = {b.name: b for b in courier_for(code).branches()}
    known = CourierBranch.objects.filter(courier=code)
    if len(rows) < known.filter(is_active=True).count() / 2:
        raise CourierUnsure("Their branch list is suddenly much shorter; keeping the one we have.")
    with transaction.atomic():
        CourierBranch.objects.bulk_create(
            [
                CourierBranch(
                    courier=code,
                    name=b.name[:120],
                    district=b.district[:60],
                    municipality=b.municipality[:120],
                    areas=b.areas,
                    fee=places.known_fee(code, b.name),  # for a branch that is new; a price we already keep stays
                    is_active=b.is_active,
                    synced_at=now,
                )
                for b in rows.values()
            ],
            update_conflicts=True,
            unique_fields=["courier", "name"],
            update_fields=["district", "municipality", "areas", "is_active", "synced_at"],
        )
        known.filter(synced_at__lt=now).update(is_active=False)  # no longer on their list
    return len(rows)


def refresh_old_branches(now=None):
    """The worker's daily job."""
    now = now or timezone.now()
    done = 0
    for code, courier in COURIERS.items():
        if not courier.configured() or (code in _tried and now - _tried[code] < RETRY_AFTER):
            continue
        if CourierBranch.objects.filter(courier=code, synced_at__gt=now - REFRESH_EVERY).exists():
            continue
        _tried[code] = now
        try:
            done += refresh_branches(code, now)
        except (CourierRefused, CourierUnsure) as exc:
            logger.warning("shipping.branches_failed", extra={"courier": code, "reason": str(exc)})
    return done


def branches(code):
    """Their active branches, fetched the first time anybody asks."""
    rows = CourierBranch.objects.filter(courier=code, is_active=True)
    if not rows.exists():
        try:
            refresh_branches(code)
        except (CourierRefused, CourierUnsure) as exc:
            raise ApplicationError(str(exc)) from None
    return rows.all()


def addresses(code):
    """Where this courier may be asked to collect, in their own words."""
    if not courier_for(code).lists_addresses:
        return []
    try:
        return courier_for(code).addresses()
    except (CourierRefused, CourierUnsure) as exc:
        raise ApplicationError(str(exc)) from None


@transaction.atomic
def ask_pickup(sender):
    """A rider really comes, so a second press within the hour is refused."""
    _must_be_live()
    sender = ShopCourier.objects.select_for_update().get(pk=sender.pk)
    now = timezone.now()
    if not sender.is_active or not courier_for(sender.courier).configured():
        raise ApplicationError("This courier is not set up for this shop.")
    if not sender.pickup_address:
        raise ApplicationError("Write the pickup address first.")
    if sender.pickup_asked_at and now - sender.pickup_asked_at < PICKUP_PAUSE:
        raise ApplicationError("A pickup was already asked for within the last hour.")
    try:
        courier_for(sender.courier).ask_pickup(sender)
    except CourierRefused as exc:
        raise ApplicationError(str(exc)) from None
    except CourierUnsure as exc:
        sender.pickup_asked_at = now
        sender.save(update_fields=["pickup_asked_at", "updated_at"])
        return sender, f"{exc} Please call them to be sure."
    sender.pickup_asked_at = now
    sender.save(update_fields=["pickup_asked_at", "updated_at"])
    return sender, "Pickup asked for."

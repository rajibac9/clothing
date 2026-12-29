"""
The website's background work, in one small process:

    python manage.py storefront_worker            # keeps running (use this in production)
    python manage.py storefront_worker --once     # one round, for cron or by hand

It asks Fonepay which QR codes were paid, puts the stock of unconfirmed orders back on sale, tells the site which
pages changed, forgets old checkout codes, and asks the couriers where the
parcels are. Running two is harmless.
"""

import logging
import signal
import threading

from django.core.management.base import BaseCommand
from django.db import close_old_connections

from apps.shipping.services import couriers, parcels
from apps.storefront.services import email_codes, online_pay, orders, refresh

logger = logging.getLogger("erpfornepal.storefront")

JOBS = (
    ("payments arrived", online_pay.poll),
    ("holds expired", orders.expire_holds),
    ("sites refreshed", refresh.deliver),
    ("old codes forgotten", email_codes.forget_old_codes),
    ("parcels checked", parcels.poll),
    ("courier branches read", couriers.refresh_old_branches),
)


class Command(BaseCommand):
    help = "Expire unconfirmed website orders and refresh changed pages."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true", help="Do one round and stop.")
        parser.add_argument("--interval", type=float, default=3.0, help="Seconds between rounds (default 3).")

    def handle(self, *args, once=False, interval=3.0, **options):
        stop = threading.Event()
        if not once:
            for name in ("SIGINT", "SIGTERM"):
                signal.signal(getattr(signal, name), lambda *_: stop.set())
            self.stdout.write("storefront worker is running")
        while True:
            for label, job in JOBS:
                if not once:
                    close_old_connections()
                try:
                    done = job()
                except Exception:  # noqa: BLE001 (one failing job, or a database restart, must not end the worker)
                    if once:
                        raise
                    logger.exception("storefront.job_failed", extra={"job": label})
                    continue
                if done:
                    self.stdout.write(f"{label}: {done}")
            if once or stop.wait(interval):
                return

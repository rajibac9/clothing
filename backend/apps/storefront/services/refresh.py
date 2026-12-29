"""
Tells the website which pages changed, so an owner sees an edit at once
instead of within five minutes.

`enqueue` writes a row in the same transaction as the change; the worker
sends it. The message is signed the way the site checks it (its
src/lib/revalidate.js): HMAC-SHA256 of "<timestamp>.<body>".
"""

import hashlib
import hmac
import json
import logging
import re
import time
import urllib.error
import urllib.request
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.settings.models import Store

from ..models import SiteRefresh

logger = logging.getLogger("erpfornepal.storefront")

TAG = re.compile(r"(?:world|collections|all|(?:collection|piece):[a-z0-9][a-z0-9-]{0,119})")
# A name with a dot that doesn't end in a number, so never "localhost" or an IP address.
DOMAIN = re.compile(r"(?=.{1,253}$)(?:[a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]([a-z0-9-]*[a-z0-9])?")
MAX_TAGS = 100
MAX_ATTEMPTS = 8  # about ten minutes of trying; the pages have refreshed themselves by then
TIMEOUT_SECONDS = 5


def enqueue(*, tenant_id, tags):
    if not settings.STOREFRONT_REVALIDATE_SECRET:
        return
    tags = sorted({t for t in tags if TAG.fullmatch(t)})
    if not tags:
        return
    now = timezone.now()
    stores = Store.objects.filter(business__tenant_id=tenant_id, is_active=True).values_list("pk", flat=True)
    SiteRefresh.objects.bulk_create([SiteRefresh(store_id=pk, tags=tags, next_attempt_at=now) for pk in stores])


class _NoRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def _post(domain, tags):
    if not DOMAIN.fullmatch(domain):
        raise ValueError("the store's domain is not a public host name")
    body = json.dumps({"tags": tags}).encode()
    stamp = str(int(time.time()))
    signature = hmac.new(settings.STOREFRONT_REVALIDATE_SECRET.encode(), stamp.encode() + b"." + body, hashlib.sha256).hexdigest()
    request = urllib.request.Request(
        settings.STOREFRONT_REVALIDATE_URL.format(domain=domain),
        data=body,
        method="POST",
        headers={"Content-Type": "application/json", "X-Timestamp": stamp, "X-Signature": f"sha256={signature}"},
    )
    with urllib.request.build_opener(_NoRedirects).open(request, timeout=TIMEOUT_SECONDS):
        pass  # anything but a 2xx raises


def _send_for(store_id, now):
    with transaction.atomic():
        rows = list(SiteRefresh.objects.select_for_update(skip_locked=True).filter(store_id=store_id, next_attempt_at__lte=now)[:500])
        if not rows:
            return False
        tags = sorted({t for row in rows for t in row.tags})
        if "all" in tags or len(tags) > MAX_TAGS:
            tags = ["all"]
        ids = [row.pk for row in rows]
        domain = Store.objects.values_list("domain", flat=True).get(pk=store_id).lower()
        try:
            _post(domain, tags)
        except (urllib.error.URLError, OSError, ValueError) as exc:
            logger.warning("storefront.refresh_failed", extra={"store_id": store_id, "reason": str(exc)[:200]})
            for row in rows:
                row.attempts += 1
                row.last_error = str(exc)[:200]
                row.next_attempt_at = now + timedelta(seconds=5 * 2**row.attempts)
            SiteRefresh.objects.filter(pk__in=[r.pk for r in rows if r.attempts >= MAX_ATTEMPTS]).delete()
            SiteRefresh.objects.bulk_update([r for r in rows if r.attempts < MAX_ATTEMPTS], ["attempts", "last_error", "next_attempt_at"])
            return False
        SiteRefresh.objects.filter(pk__in=ids).delete()
        return True


def deliver(now=None):
    """One signed call per shop with something to say, however many edits there were."""
    now = now or timezone.now()
    stores = SiteRefresh.objects.filter(next_attempt_at__lte=now).order_by().values_list("store_id", flat=True).distinct()
    return sum(_send_for(pk, now) for pk in list(stores))

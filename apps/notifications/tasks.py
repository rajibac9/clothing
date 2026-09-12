"""
Plain, directly-callable functions (spec section 40) — deliberately NOT
Celery tasks, because nothing in this project runs Celery/Redis yet (no
`CELERY_*` setting, no broker, no worker process anywhere in `config/`
or `requirements/`). Introducing one just for this phase would be
"a competing task queue" the spec explicitly warns against (section 40).

Instead this follows the EXACT precedent Phase 20 already established
for `apps.loyalty.services.expiration.expire_points_for_tenant` (a plain
function, invoked today by a management command a cron entry runs, and
also invoked directly at request time when the timing calls for it):
every function below is called directly by `services.emit_event` (via
`transaction.on_commit`) for one-shot best-effort delivery, AND by a
management command for retry/cleanup/periodic/digest sweeps. A future
phase that introduces a real task queue can register these SAME
functions as tasks with zero change to their bodies or signatures.
"""

import logging

from django.db import transaction
from django.utils import timezone

from .choices import DeliveryStatus
from .constants import CRITICAL_RETENTION_DAYS, CRITICAL_TYPES, DEFAULT_RETENTION_DAYS, MAX_DELIVERY_ATTEMPTS
from .models import Notification, NotificationDelivery, NotificationSettings

logger = logging.getLogger("erpfornepal.notifications")


def _is_quiet_now(*, notification):
    """spec section 56 — quiet hours are evaluated in the RECIPIENT
    TENANT's own timezone (the same "never the server's" discipline
    `apps.reports.dates` established), and never apply to a CRITICAL
    type or an URGENT-priority notification."""
    if notification.notification_type in CRITICAL_TYPES or notification.priority == "urgent":
        return False
    settings_row = NotificationSettings.objects.filter(tenant=notification.tenant, user=notification.recipient).first()
    if settings_row is None or not settings_row.quiet_hours_enabled:
        return False
    import zoneinfo

    try:
        tz = zoneinfo.ZoneInfo(notification.tenant.timezone)
    except Exception:
        tz = zoneinfo.ZoneInfo("UTC")
    local_time = timezone.now().astimezone(tz).time()
    return settings_row.in_quiet_hours(local_time)


def deliver_email(delivery_id):
    """Sends one pending/failed `NotificationDelivery` (channel=EMAIL).
    Bounded retries (spec section 41): a delivery that has already
    reached `MAX_DELIVERY_ATTEMPTS` is left FAILED and never retried
    again automatically. A provider outage never raises back to the
    caller (spec section 79) — every exception is caught and recorded."""
    try:
        delivery = NotificationDelivery.objects.select_related("notification", "notification__recipient", "notification__tenant").get(
            pk=delivery_id
        )
    except NotificationDelivery.DoesNotExist:
        return

    if delivery.status in (DeliveryStatus.SENT, DeliveryStatus.DELIVERED, DeliveryStatus.CANCELLED):
        return
    if delivery.attempts >= MAX_DELIVERY_ATTEMPTS:
        return

    if _is_quiet_now(notification=delivery.notification):
        logger.info("notifications.email_deferred_quiet_hours", extra={"delivery_id": delivery.pk})
        return  # stays PENDING; a later retry sweep (after quiet hours end) picks it up

    from .channels import CHANNEL_REGISTRY
    from .choices import DeliveryChannel

    delivery.attempts += 1
    try:
        CHANNEL_REGISTRY[DeliveryChannel.EMAIL].send(delivery.notification, delivery=delivery)
    except Exception as exc:  # noqa: BLE001 — spec section 79: an external provider failing must never propagate
        delivery.last_error = str(exc)[:500]
        if delivery.attempts >= MAX_DELIVERY_ATTEMPTS:
            delivery.status = DeliveryStatus.FAILED
            delivery.failed_at = timezone.now()
        delivery.save(update_fields=["attempts", "last_error", "status", "failed_at", "updated_at"])
        logger.warning("notifications.email_delivery_failed", extra={"delivery_id": delivery.pk, "error": delivery.last_error})
        return

    delivery.status = DeliveryStatus.SENT
    delivery.sent_at = timezone.now()
    delivery.save(update_fields=["attempts", "status", "sent_at", "updated_at"])
    logger.info("notifications.email_delivered", extra={"delivery_id": delivery.pk})


def retry_failed_deliveries():
    """Re-attempts every delivery still eligible (PENDING — including
    ones deferred by quiet hours — or FAILED with attempts remaining).
    Called by `manage.py retry_notification_deliveries` (cron)."""
    deliveries = NotificationDelivery.objects.filter(
        status__in=[DeliveryStatus.PENDING, DeliveryStatus.FAILED], attempts__lt=MAX_DELIVERY_ATTEMPTS
    ).values_list("pk", flat=True)
    count = 0
    for delivery_id in deliveries:
        deliver_email(delivery_id)
        count += 1
    return count


def cleanup_expired_notifications(*, now=None):
    """spec section 76-77 — retention, never an unbounded table.
    CRITICAL types (security/accounting/system) get a longer default
    trail (`CRITICAL_RETENTION_DAYS`) than everything else
    (`DEFAULT_RETENTION_DAYS`); an explicit `expires_at` on a row (if
    ever set) is always honored first. Called by
    `manage.py cleanup_notifications` (cron)."""
    now = now or timezone.now()
    ordinary_cutoff = now - timezone.timedelta(days=DEFAULT_RETENTION_DAYS)
    critical_cutoff = now - timezone.timedelta(days=CRITICAL_RETENTION_DAYS)

    explicit = Notification.objects.filter(expires_at__isnull=False, expires_at__lt=now)
    ordinary = Notification.objects.filter(expires_at__isnull=True, created_at__lt=ordinary_cutoff).exclude(
        notification_type__in=CRITICAL_TYPES
    )
    critical = Notification.objects.filter(
        expires_at__isnull=True, created_at__lt=critical_cutoff, notification_type__in=CRITICAL_TYPES
    )

    with transaction.atomic():
        deleted = explicit.delete()[0] + ordinary.delete()[0] + critical.delete()[0]
    logger.info("notifications.cleanup_ran", extra={"deleted": deleted})
    return deleted


def run_periodic_alert_checks(*, tenant=None):
    """Time-based checks that have no single triggering signal (spec
    sections 26, 65) — promotions ending soon, coupons near their usage
    limit, and the accounting balance-sheet integrity check. Iterates
    every accessible tenant unless one is given. Called by
    `manage.py run_periodic_alert_checks` (cron)."""
    from apps.tenants.models import Tenant

    from .periodic_checks import check_accounting_integrity, check_coupons_near_limit, check_promotions_ending_soon

    tenants = [tenant] if tenant is not None else list(Tenant.objects.accessible())
    total = 0
    for one_tenant in tenants:
        for check in (check_promotions_ending_soon, check_coupons_near_limit, check_accounting_integrity):
            try:
                total += len(check(one_tenant))
            except Exception:  # noqa: BLE001 — one tenant's bad data must never abort the whole sweep
                logger.exception("notifications.periodic_check_failed", extra={"tenant_id": one_tenant.pk, "check": check.__name__})
    return total


def send_daily_digest(*, tenant=None):
    from apps.tenants.models import Tenant

    from .digest import send_digest_for_tenant

    tenants = [tenant] if tenant is not None else list(Tenant.objects.accessible())
    return sum(send_digest_for_tenant(t, "daily") for t in tenants)


def send_weekly_digest(*, tenant=None):
    from apps.tenants.models import Tenant

    from .digest import send_digest_for_tenant

    tenants = [tenant] if tenant is not None else list(Tenant.objects.accessible())
    return sum(send_digest_for_tenant(t, "weekly") for t in tenants)

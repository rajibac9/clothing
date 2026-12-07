"""
Daily/weekly digest content (spec section 57) — built ENTIRELY from
`apps.reports.selectors`, never a second calculation of sales/inventory/
expense figures (Development Rule 66/67's continuation: this app has no
business-figure calculations of its own, exactly like `apps.reports`
itself has no models of its own).

Recipients are whoever explicitly opted in via their own
`NotificationSettings.daily_digest_enabled`/`weekly_digest_enabled` —
digests are the one notification type this app fans out by OPT-IN
rather than by RBAC permission (spec section 57 frames it as a personal
subscription, not an authorization question), though a recipient still
only ever gets one if they also hold `reports.dashboard.view` (no point
subscribing someone to figures they aren't authorized to see).
"""

from apps.reports.dates import resolve_period
from apps.reports.selectors.dashboard import business_dashboard
from apps.roles.engine import has_permission

from .choices import NotificationType
from .events import NotificationEvent, emit_event
from .models import NotificationSettings
from .resolvers import resolve_business

_PRESET_BY_KIND = {"daily": "yesterday", "weekly": "last_week"}
_TYPE_BY_KIND = {"daily": NotificationType.DAILY_DIGEST, "weekly": NotificationType.WEEKLY_DIGEST}
_FLAG_BY_KIND = {"daily": "daily_digest_enabled", "weekly": "weekly_digest_enabled"}


def _format_digest_body(dashboard, *, currency, period_label):
    """Reuses `business_dashboard()`'s OWN field names verbatim (Development
    Rule 67's continuation) — never recomputed, never renamed."""
    today = dashboard.get("today", {})
    inventory = dashboard.get("inventory", {})
    lines = [
        f"{period_label} summary:",
        f"Sales: {currency} {today.get('sales', '0')} ({today.get('orders', 0)} orders)",
        f"Low stock items: {inventory.get('low_stock', 0)}",
        f"Out of stock items: {inventory.get('out_of_stock', 0)}",
    ]
    return " | ".join(lines)


def send_digest_for_tenant(tenant, kind):
    """`kind` is 'daily' or 'weekly'. Returns the number of digest
    notifications created."""
    business = resolve_business(tenant)
    if business is None:
        return 0

    period = resolve_period(tenant=tenant, preset=_PRESET_BY_KIND[kind])
    dashboard = business_dashboard(tenant=tenant, business=business, include_advanced=False)
    body = _format_digest_body(dashboard, currency=tenant.currency, period_label=period.label)

    flag = _FLAG_BY_KIND[kind]
    recipient_ids = [
        row.user_id
        for row in NotificationSettings.objects.filter(tenant=tenant, **{flag: True}).select_related("user")
        if has_permission(row.user, tenant, "reports.dashboard.view")
    ]
    if not recipient_ids:
        return 0

    event = NotificationEvent(
        notification_type=_TYPE_BY_KIND[kind],
        tenant=tenant,
        source_event_id=f"{kind}_digest:{tenant.pk}:{period.start_date.isoformat()}",
        action_type="VIEW_DASHBOARD",
        context={"digest_body": body},
        recipient_ids=recipient_ids,
    )
    return len(emit_event(event))

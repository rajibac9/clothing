"""
Service layer — the ONLY place a `Notification` row is ever created or
its lifecycle mutated (mirrors `apps.loyalty.services.ledger._post_transaction`'s
own "one sanctioned entry point" discipline). Views, signals, and
management commands all call into this module; none of them ever call
`Notification.objects.create()` directly.

TRANSACTION SAFETY (spec section 80): `emit_event()` is deliberately NOT
wrapped in its own `@transaction.atomic` spanning the caller's work — it
is always invoked from inside `_safe()` (see `signals.py`) or from a
management command's own already-committed context, and any failure
inside it is caught and logged, never propagated back to break the sale/
purchase/expense/etc. transaction that triggered it.
"""

import logging
import re
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.utils import timezone

from .choices import DeliveryChannel, NotificationStatus
from .constants import CRITICAL_TYPES, IMPLEMENTED_CHANNELS
from .default_templates import DEFAULT_TEMPLATES
from .models import Notification, NotificationSettings, NotificationTemplate, NotificationTypePreference
from .resolvers import recipients_for_permission, resolve_business
from .rules import evaluate_condition, is_in_cooldown, resolve_effective_rule

logger = logging.getLogger("erpfornepal.notifications")

_VAR_RE = re.compile(r"\{\{\s*([a-zA-Z0-9_]+)\s*\}\}")


def _render_string(template, context):
    """Safe `{{variable}}` substitution ONLY (spec section 58) — never
    Python `.format()`/f-strings on untrusted templates, never `eval`.
    An unknown variable is left as-is rather than raising."""

    def repl(match):
        key = match.group(1)
        value = context.get(key)
        return str(value) if value is not None else match.group(0)

    return _VAR_RE.sub(repl, template)


def render_notification(*, business, notification_type, channel, language, context):
    """Returns `(title, message)`. Prefers an active per-business
    `NotificationTemplate` override; falls back to the built-in English
    default (spec sections 58-59)."""
    template = None
    if business is not None:
        template = NotificationTemplate.objects.filter(
            business=business, notification_type=notification_type, channel=channel, language=language, is_active=True
        ).first()
        if template is None and language != "en":
            # Fall back to the business's own English override before the
            # hard-coded default, then to the hard-coded default itself.
            template = NotificationTemplate.objects.filter(
                business=business, notification_type=notification_type, channel=channel, language="en", is_active=True
            ).first()

    if template is not None:
        title_template, message_template = template.title_template, template.message_template
    else:
        title_template, message_template = DEFAULT_TEMPLATES.get(notification_type, (notification_type, "{{message}}"))

    return _render_string(title_template, context), _render_string(message_template, context)


# ---------------------------------------------------------------------------
# Preferences
# ---------------------------------------------------------------------------

def get_or_create_settings(*, tenant, user):
    settings_row, _ = NotificationSettings.objects.get_or_create(tenant=tenant, user=user)
    return settings_row


def get_effective_channels(*, tenant, user, notification_type, rule_channels):
    """Intersects the rule's channels with this user's own per-type
    preference (if they ever set one) — but a CRITICAL type (spec
    section 33) always keeps IN_APP regardless of preference."""
    channels = set(rule_channels) & IMPLEMENTED_CHANNELS
    pref = NotificationTypePreference.objects.filter(tenant=tenant, user=user, notification_type=notification_type).first()
    if pref is not None:
        allowed = set()
        if pref.in_app_enabled:
            allowed.add(DeliveryChannel.IN_APP)
        if pref.email_enabled:
            allowed.add(DeliveryChannel.EMAIL)
        if pref.push_enabled:
            allowed.add(DeliveryChannel.PUSH)
        channels &= allowed
    if notification_type in CRITICAL_TYPES:
        channels.add(DeliveryChannel.IN_APP)
    return channels


# ---------------------------------------------------------------------------
# Creation (the one insert point)
# ---------------------------------------------------------------------------

def create_notification(
    *,
    tenant,
    recipient,
    notification_type,
    title,
    message,
    severity,
    priority,
    entity_type="",
    entity_id="",
    action_type="",
    metadata=None,
    dedup_key="",
    source_event_id="",
    expires_at=None,
):
    """Creates one `Notification`, honoring both idempotency constraints.
    Returns `(notification, created)` — `created=False` means an
    identical event/active-alert already exists for this recipient and
    nothing new was inserted (spec sections 11-13, 49)."""
    if source_event_id:
        existing = Notification.objects.filter(
            tenant=tenant, recipient=recipient, notification_type=notification_type, source_event_id=source_event_id
        ).first()
        if existing is not None:
            return existing, False
    if dedup_key:
        existing = Notification.objects.filter(
            tenant=tenant, recipient=recipient, dedup_key=dedup_key, status=NotificationStatus.ACTIVE
        ).first()
        if existing is not None:
            return existing, False

    try:
        with transaction.atomic():
            notification = Notification.objects.create(
                tenant=tenant,
                recipient=recipient,
                notification_type=notification_type,
                title=title[:255],
                message=message,
                severity=severity,
                priority=priority,
                entity_type=entity_type,
                entity_id=str(entity_id) if entity_id else "",
                action_type=action_type,
                metadata=metadata or {},
                dedup_key=dedup_key,
                source_event_id=source_event_id,
                expires_at=expires_at,
            )
    except IntegrityError:
        # Lost an idempotency/dedup race to a concurrent identical event.
        lookup = {"tenant": tenant, "recipient": recipient}
        if source_event_id:
            lookup.update(notification_type=notification_type, source_event_id=source_event_id)
        else:
            lookup.update(dedup_key=dedup_key, status=NotificationStatus.ACTIVE)
        return Notification.objects.get(**lookup), False

    return notification, True


def resolve_by_dedup_key(*, tenant, dedup_key):
    """Automatically closes EVERY recipient's copy of an active,
    condition-based alert sharing `dedup_key` — used when the underlying
    condition clears on its own (e.g. stock replenished). Manual
    acknowledge/resolve/dismiss (below) only ever touches one row."""
    if not dedup_key:
        return 0
    return Notification.objects.filter(tenant=tenant, dedup_key=dedup_key, status=NotificationStatus.ACTIVE).update(
        status=NotificationStatus.RESOLVED, resolved_at=timezone.now()
    )


# ---------------------------------------------------------------------------
# Lifecycle actions (always scoped to the caller's own row — see
# NOTIFICATION_ARCHITECTURE.md's "my inbox is mine" design note)
# ---------------------------------------------------------------------------

def mark_read(*, notification):
    if notification.is_read:
        return notification
    notification.is_read = True
    notification.read_at = timezone.now()
    notification.save(update_fields=["is_read", "read_at", "updated_at"])
    return notification


def mark_all_read(*, tenant, user):
    return Notification.objects.filter(tenant=tenant, recipient=user, is_read=False).update(
        is_read=True, read_at=timezone.now()
    )


def dismiss(*, notification, user):
    notification.status = NotificationStatus.DISMISSED
    notification.dismissed_at = timezone.now()
    notification.dismissed_by = user
    notification.save(update_fields=["status", "dismissed_at", "dismissed_by", "updated_at"])
    return notification


def acknowledge(*, notification, user):
    notification.status = NotificationStatus.ACKNOWLEDGED
    notification.acknowledged_at = timezone.now()
    notification.acknowledged_by = user
    notification.save(update_fields=["status", "acknowledged_at", "acknowledged_by", "updated_at"])
    return notification


def resolve(*, notification, user):
    notification.status = NotificationStatus.RESOLVED
    notification.resolved_at = timezone.now()
    notification.resolved_by = user
    notification.save(update_fields=["status", "resolved_at", "resolved_by", "updated_at"])
    return notification


def get_unread_count(*, tenant, user):
    return Notification.objects.filter(tenant=tenant, recipient=user, is_read=False).count()


# ---------------------------------------------------------------------------
# emit_event — the event -> rule -> recipients -> notification pipeline
# ---------------------------------------------------------------------------

def emit_event(event):
    """`event` is a `events.NotificationEvent`. Returns the list of newly
    created `Notification` rows (empty if the rule says this isn't
    significant, is on cooldown, is inactive, or every recipient already
    has an identical row)."""
    rule = resolve_effective_rule(tenant=event.tenant, event_type=event.notification_type)
    if rule is None:
        return []

    if not evaluate_condition(value=event.metric_value, comparison=rule.comparison, threshold=rule.threshold):
        return []

    if event.dedup_key and is_in_cooldown(tenant=event.tenant, dedup_key=event.dedup_key, cooldown_minutes=rule.cooldown_minutes):
        return []

    if event.recipient_ids is not None:
        from django.contrib.auth import get_user_model

        User = get_user_model()
        recipients = list(User.objects.filter(pk__in=event.recipient_ids))
    else:
        recipients = recipients_for_permission(
            event.tenant, rule.permission_code, exclude_user_ids=event.exclude_user_ids
        )

    business = resolve_business(event.tenant)
    created_notifications = []
    for recipient in recipients:
        title, message = render_notification(
            business=business,
            notification_type=event.notification_type,
            channel=DeliveryChannel.IN_APP,
            language=get_or_create_settings(tenant=event.tenant, user=recipient).language,
            context=event.context,
        )
        notification, created = create_notification(
            tenant=event.tenant,
            recipient=recipient,
            notification_type=event.notification_type,
            title=title,
            message=message,
            severity=rule.severity,
            priority=rule.priority,
            entity_type=event.entity_type,
            entity_id=event.entity_id,
            action_type=event.action_type,
            metadata=event.context,
            dedup_key=event.dedup_key,
            source_event_id=event.source_event_id,
        )
        if not created:
            continue
        created_notifications.append(notification)

        channels = get_effective_channels(
            tenant=event.tenant, user=recipient, notification_type=event.notification_type, rule_channels=rule.channels
        )
        if DeliveryChannel.EMAIL in channels:
            from .models import NotificationDelivery

            delivery = NotificationDelivery.objects.create(notification=notification, channel=DeliveryChannel.EMAIL)
            transaction.on_commit(lambda delivery_id=delivery.pk: _deliver_email_later(delivery_id))

    logger.info(
        "notifications.event_emitted",
        extra={
            "event_type": event.notification_type,
            "tenant_id": event.tenant.pk if event.tenant else None,
            "recipients": len(recipients),
            "created_count": len(created_notifications),
        },
    )
    return created_notifications


def _deliver_email_later(delivery_id):
    """Fires only after the triggering transaction has actually
    committed (spec section 80) — a failure here can never roll back the
    sale/purchase/expense/etc. that caused it. No Celery/Redis exists in
    this project (see docs/notifications/NOTIFICATION_ARCHITECTURE.md);
    this is a synchronous best-effort send today, structured as a plain
    function specifically so a future real task queue can call it
    unchanged (see `tasks.py`)."""
    from .tasks import deliver_email

    deliver_email(delivery_id)

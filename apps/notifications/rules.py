"""
Rule resolution and (safe, structured) condition evaluation — spec
sections 29-31, 65, 83-84.

`resolve_effective_rule` never mutates the database (no auto-provisioned
rows — see `constants.py`'s own module docstring for why). It returns a
plain, immutable `EffectiveRule` regardless of whether it came from a
real `AlertRule` row or the built-in default — callers never need to
know which.
"""

from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from typing import Optional

from django.utils import timezone

from .choices import RuleComparison
from .constants import DEFAULT_ALERT_RULES
from .models import AlertRule
from .resolvers import resolve_business


@dataclass(frozen=True)
class EffectiveRule:
    severity: str
    priority: str
    channels: list
    permission_code: Optional[str]
    threshold: Optional[Decimal]
    comparison: str
    cooldown_minutes: int
    source: str  # "custom" or "default" — informational only (see AlertRule admin/API)


def resolve_effective_rule(*, tenant, event_type) -> Optional[EffectiveRule]:
    """A tenant's own active `AlertRule` for `event_type`, else the
    built-in default, else `None` if this event type has no default at
    all (a catalog-only type nothing in this phase ever emits)."""
    business = resolve_business(tenant)
    if business is not None:
        custom = AlertRule.objects.filter(business=business, event_type=event_type, is_active=True).first()
        if custom is not None:
            return EffectiveRule(
                severity=custom.severity,
                priority=custom.priority,
                channels=list(custom.channels),
                permission_code=custom.recipient_permission_code,
                threshold=custom.threshold_value,
                comparison=custom.comparison,
                cooldown_minutes=custom.cooldown_minutes,
                source="custom",
            )
        # An explicit, inactive override means "this tenant turned this
        # alert off" — never silently fall through to the default.
        if AlertRule.objects.filter(business=business, event_type=event_type, is_active=False).exists():
            return None

    default = DEFAULT_ALERT_RULES.get(event_type)
    if default is None:
        return None
    threshold = Decimal(default["threshold"]) if default["threshold"] is not None else None
    return EffectiveRule(
        severity=default["severity"],
        priority=default["priority"],
        channels=list(default["channels"]),
        permission_code=default["permission_code"],
        threshold=threshold,
        comparison=default.get("comparison", RuleComparison.GTE),
        cooldown_minutes=default["cooldown_minutes"],
        source="default",
    )


_COMPARISONS = {
    RuleComparison.GTE: lambda value, threshold: value >= threshold,
    RuleComparison.GT: lambda value, threshold: value > threshold,
    RuleComparison.LTE: lambda value, threshold: value <= threshold,
    RuleComparison.LT: lambda value, threshold: value < threshold,
    RuleComparison.EQ: lambda value, threshold: value == threshold,
}


def evaluate_condition(*, value, comparison, threshold) -> bool:
    """The ONLY place an `AlertRule.comparison` is ever interpreted
    (spec section 83). `value`/`threshold` are always pre-computed
    Decimals the caller already derived from real domain data — never a
    field name, never a raw expression."""
    if threshold is None:
        return True  # no threshold configured for this event type — always significant
    try:
        value = Decimal(value)
    except (InvalidOperation, TypeError):
        return False
    fn = _COMPARISONS.get(comparison)
    return bool(fn and fn(value, Decimal(threshold)))


def is_in_cooldown(*, tenant, dedup_key, cooldown_minutes) -> bool:
    """spec section 65 — a rule's `cooldown_minutes` prevents the SAME
    condition (by `dedup_key`) from re-notifying too frequently,
    independent of the ACTIVE-alert uniqueness constraint (which only
    prevents a duplicate while one is already unresolved)."""
    if not dedup_key or not cooldown_minutes:
        return False
    from .models import Notification

    cutoff = timezone.now() - timezone.timedelta(minutes=cooldown_minutes)
    return Notification.objects.filter(tenant=tenant, dedup_key=dedup_key, created_at__gte=cutoff).exists()


# ---------------------------------------------------------------------------
# AlertRule management (spec section 82) — the one place a rule row is
# ever created/changed, mirroring every other app's own service-layer
# discipline. `AlertRule.clean()` (called via `full_clean()`) is the
# single place `recipient_permission_code`/`channels` are validated —
# never duplicated here.
# ---------------------------------------------------------------------------

def create_alert_rule(*, business, created_by, **fields):
    rule = AlertRule(business=business, created_by=created_by, **fields)
    rule.full_clean()
    rule.save()
    return rule


def update_alert_rule(*, rule, **fields):
    for field, value in fields.items():
        setattr(rule, field, value)
    rule.full_clean()
    rule.save()
    return rule


def delete_alert_rule(*, rule):
    rule.delete()

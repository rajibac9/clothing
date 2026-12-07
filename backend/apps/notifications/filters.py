"""
Allowlisted query-param filtering for the notification list endpoint
(spec sections 35-36) — never an arbitrary client-supplied ORM lookup.
"""

from .constants import ALERT_TYPES

_TRUE_VALUES = {"true", "1", "yes"}


def apply_notification_filters(queryset, params):
    is_read = params.get("is_read")
    if is_read is not None:
        queryset = queryset.filter(is_read=is_read.lower() in _TRUE_VALUES)

    status = params.get("status")
    if status:
        queryset = queryset.filter(status=status)

    severity = params.get("severity")
    if severity:
        queryset = queryset.filter(severity=severity)

    notification_type = params.get("type")
    if notification_type:
        queryset = queryset.filter(notification_type=notification_type)

    entity_type = params.get("entity_type")
    if entity_type:
        queryset = queryset.filter(entity_type=entity_type)

    alerts_only = params.get("alerts_only")
    if alerts_only is not None and alerts_only.lower() in _TRUE_VALUES:
        queryset = queryset.filter(notification_type__in=ALERT_TYPES)

    date_from = params.get("date_from")
    if date_from:
        queryset = queryset.filter(created_at__date__gte=date_from)
    date_to = params.get("date_to")
    if date_to:
        queryset = queryset.filter(created_at__date__lte=date_to)

    return queryset

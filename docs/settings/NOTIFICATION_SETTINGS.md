# Notification Settings (Phase 24)

No new model — deliberately. Inspection (spec section 96, step 15)
confirmed Phase 22's own `apps.notifications` already fully covers
every concept spec sections 44-46 ask for:

| Spec concept | Already owned by (Phase 22) |
|---|---|
| Per-type enable/disable (Low Stock, New Sale, Payment Received, ...) | `NotificationTypePreference` |
| Channels (In-App/Email; SMS/WhatsApp explicitly NOT pretended to exist) | `DeliveryChannel`, `constants.IMPLEMENTED_CHANNELS` |
| Alert thresholds/audiences (Low stock, payment due, purchase approval, ...) | `AlertRule` |
| Quiet hours, digest opt-in, language | `NotificationSettings` |

Building a second, competing settings surface here would violate spec
sections 97-98 ("do not duplicate module logic") and Development Rule
101/102 in exactly the same way a second Attachment system for Expense
would have in Phase 23. A frontend "Settings → Notifications" section
should call Phase 22's own endpoints directly
(`/api/v1/notifications/preferences/`, `/api/v1/notifications/rules/`)
— see `docs/notifications/NOTIFICATION_API.md`.

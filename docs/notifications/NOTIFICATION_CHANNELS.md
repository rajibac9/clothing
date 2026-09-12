# Notification Channels (Phase 22)

```text
NotificationChannel (channels/base.py, abstract)
       |
       |-- InAppChannel   (channels/in_app.py)   IMPLEMENTED
       |-- EmailChannel   (channels/email.py)     IMPLEMENTED
       +-- PushChannel    (channels/push.py)      INTERFACE ONLY
```

Future (interface-compatible, not implemented — spec sections 45-46):
`SMSChannel`, `WhatsAppChannel`.

## InAppChannel

spec section 42: for in-app, delivery is immediate database
availability. `send()` is a trivial `return True` — the `Notification`
row's existence already IS the delivery. No `NotificationDelivery` row
is ever created for this channel.

## EmailChannel

Reuses this project's OWN, already-configured email infrastructure
(`EMAIL_BACKEND`/`DEFAULT_FROM_EMAIL`, `config/settings/base.py`, Phase
03) via `django.core.mail.send_mail` — never a second, hard-coded
provider (spec section 43). Swapping the backend (console -> SMTP -> a
real provider) is an environment/settings change this channel needs no
code change for, exactly like the verification/password-reset emails
Phase 03 already sends.

Every EMAIL send gets its own `NotificationDelivery` row
(`PENDING -> SENT -> FAILED`, `DELIVERED` reserved for a future
provider-webhook integration this phase doesn't have). Scheduled via
`transaction.on_commit` inside `emit_event` (spec section 80 — never
before the triggering business transaction has actually committed).

**Bounded retries** (spec section 41): `constants.MAX_DELIVERY_ATTEMPTS`
(3). `manage.py retry_notification_deliveries` re-attempts every
PENDING/FAILED delivery still within budget; once exhausted, a delivery
stays FAILED permanently — never retried forever.

**Provider failure never breaks the ERP** (spec sections 78-79):
`tasks.deliver_email` catches every exception from `EmailChannel.send()`,
records it on the `NotificationDelivery` row, and returns — the
`Notification` row itself is completely unaffected either way.

**Quiet hours** (spec section 56): `tasks._is_quiet_now` checks the
recipient's `NotificationSettings.quiet_hours_*` in the TENANT's own
timezone (never the server's — the same discipline `apps.reports.dates`
established in Phase 21) before sending. A CRITICAL type or URGENT
priority always bypasses quiet hours. A deferred send simply stays
PENDING for the next retry sweep after quiet hours end — it is never
lost.

## PushChannel

spec section 44: the interface is prepared (Web Push and mobile push
can both implement this same `send(notification, delivery=None)`
signature later) but `send()` unconditionally raises
`NotImplementedError`. `constants.IMPLEMENTED_CHANNELS` excludes `PUSH`,
and `AlertRule.clean()` rejects any rule that names it — this channel is
never actually reachable from any code path in this phase.

## SMS / WhatsApp

Not implemented at all (spec sections 45-46: "do not send SMS without
configured provider credentials and user/business consent"). No
`SMSChannel`/`WhatsAppChannel` class exists yet — `DeliveryChannel.SMS`/
`WHATSAPP` are schema values only, so a future phase can add real
channel classes and register them in `channels/__init__.py`'s
`CHANNEL_REGISTRY` without any migration.

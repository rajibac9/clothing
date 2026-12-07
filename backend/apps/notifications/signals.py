"""
Every live event this app reacts to (spec sections 3, 48; `constants.
LIVE_EVENT_TYPES`) — wired via Django signals on OTHER apps' models,
never by editing those apps' own files, exactly mirroring
`apps.loyalty.signals`/`apps.promotions.signals`'s own precedent. Every
handler is wrapped in `_safe()` so a bug or misconfiguration here can
NEVER break the Sales/Purchasing/Expenses/Returns/Payments/Accounts
transaction that triggered it (spec section 80).

TRANSITION DETECTION: most of the domain models this file listens to
save a status transition with an explicit `update_fields=[...,"status",...]`
(confirmed by inspecting every service function this phase hooks into —
see `docs/notifications/NOTIFICATION_ARCHITECTURE.md`'s "signal wiring"
table). Checking `"status" in update_fields` before comparing
`instance.status` means an unrelated save (e.g. editing an order's
internal notes) never re-fires a transition handler — a general
technique available to any later phase without touching the model being
observed. `PaymentTransaction`/`LoginEvent`/`SalesOrder`(loyalty's own
precedent) don't use `update_fields` for their terminal-status saves;
those handlers instead rely on the status itself being reachable exactly
once (an already-enforced invariant in each of those apps).
"""

import logging

from django.contrib.auth import get_user_model
from django.db.models.signals import post_save
from django.dispatch import receiver
from django.utils import timezone

from apps.reports.dates import safe_percentage

from .choices import NotificationType
from .events import NotificationEvent, emit_event
from .services import resolve_by_dedup_key

logger = logging.getLogger("erpfornepal.notifications")
User = get_user_model()


def _safe(fn, *, instance):
    try:
        fn(instance)
    except Exception:  # noqa: BLE001 — spec section 80: never break the caller's own transaction
        logger.exception(
            "notifications.signal_handler_failed", extra={"handler": fn.__name__, "instance_pk": getattr(instance, "pk", None)}
        )


def _transitioned_to(update_fields, instance, target):
    return bool(update_fields) and "status" in update_fields and instance.status == target


# ---------------------------------------------------------------------------
# Inventory (spec sections 9-13)
# ---------------------------------------------------------------------------

@receiver(post_save, sender="inventory.InventoryBalance")
def _on_inventory_balance_saved(sender, instance, update_fields=None, **kwargs):
    if not update_fields or "on_hand_quantity" not in update_fields:
        return
    _safe(_handle_inventory_balance_changed, instance=instance)


def _handle_inventory_balance_changed(balance):
    tenant = balance.warehouse.business.tenant
    item = balance.item
    context = {
        "product_name": str(item),
        "sku": item.sku,
        "warehouse_name": balance.warehouse.name,
        "available_quantity": str(balance.available_quantity),
        "reorder_level": str(balance.reorder_level),
    }
    low_key = f"low_stock:{balance.public_id}"
    oos_key = f"out_of_stock:{balance.public_id}"

    if balance.available_quantity <= 0:
        resolve_by_dedup_key(tenant=tenant, dedup_key=low_key)
        emit_event(
            NotificationEvent(
                notification_type=NotificationType.OUT_OF_STOCK, tenant=tenant, dedup_key=oos_key,
                entity_type="INVENTORY_BALANCE", entity_id=str(balance.public_id), action_type="VIEW_PRODUCT", context=context,
            )
        )
    elif balance.is_low_stock:
        resolve_by_dedup_key(tenant=tenant, dedup_key=oos_key)
        emit_event(
            NotificationEvent(
                notification_type=NotificationType.LOW_STOCK, tenant=tenant, dedup_key=low_key,
                entity_type="INVENTORY_BALANCE", entity_id=str(balance.public_id), action_type="VIEW_PRODUCT", context=context,
            )
        )
    else:
        resolve_by_dedup_key(tenant=tenant, dedup_key=low_key)
        resolve_by_dedup_key(tenant=tenant, dedup_key=oos_key)


# ---------------------------------------------------------------------------
# Sales (spec sections 17-18)
# ---------------------------------------------------------------------------

@receiver(post_save, sender="sales.SalesOrder")
def _on_sales_order_saved(sender, instance, update_fields=None, **kwargs):
    if _transitioned_to(update_fields, instance, "cancelled"):
        _safe(_handle_sale_cancelled, instance=instance)
    elif _transitioned_to(update_fields, instance, "confirmed"):
        _safe(_handle_sale_confirmed_large_sale, instance=instance)
        _safe(_handle_sale_confirmed_large_discount, instance=instance)


def _handle_sale_cancelled(order):
    emit_event(
        NotificationEvent(
            notification_type=NotificationType.SALE_CANCELLED, tenant=order.tenant,
            source_event_id=f"sale_cancelled:{order.public_id}",
            entity_type="SALES_ORDER", entity_id=str(order.public_id), action_type="VIEW_SALES_ORDER",
            context={"order_number": order.order_number},
        )
    )


def _handle_sale_confirmed_large_sale(order):
    emit_event(
        NotificationEvent(
            notification_type=NotificationType.LARGE_SALE, tenant=order.tenant,
            source_event_id=f"large_sale:{order.public_id}",
            entity_type="SALES_ORDER", entity_id=str(order.public_id), action_type="VIEW_SALES_ORDER",
            context={"order_number": order.order_number, "currency": order.currency, "amount": str(order.total_amount)},
            metric_value=order.total_amount,
        )
    )


def _handle_sale_confirmed_large_discount(order):
    discount_percent = safe_percentage(order.discount_amount, order.subtotal) or 0
    emit_event(
        NotificationEvent(
            notification_type=NotificationType.LARGE_DISCOUNT, tenant=order.tenant,
            source_event_id=f"large_discount:{order.public_id}",
            entity_type="SALES_ORDER", entity_id=str(order.public_id), action_type="VIEW_SALES_ORDER",
            context={"order_number": order.order_number, "discount_percent": str(discount_percent)},
            metric_value=discount_percent,
        )
    )


# ---------------------------------------------------------------------------
# Payments (spec section 20)
# ---------------------------------------------------------------------------

@receiver(post_save, sender="payments.PaymentTransaction")
def _on_payment_transaction_saved(sender, instance, **kwargs):
    _safe(_handle_payment_transaction, instance=instance)


def _handle_payment_transaction(txn):
    if txn.status == "failed":
        emit_event(
            NotificationEvent(
                notification_type=NotificationType.PAYMENT_FAILED, tenant=txn.tenant,
                source_event_id=f"payment_failed:{txn.public_id}",
                entity_type="PAYMENT_TRANSACTION", entity_id=str(txn.public_id), action_type="VIEW_PAYMENT",
                context={"currency": txn.currency, "amount": str(txn.amount), "failure_code": txn.failure_code or "unknown"},
            )
        )
    elif txn.status == "success" and txn.transaction_type == "refund":
        emit_event(
            NotificationEvent(
                notification_type=NotificationType.PAYMENT_REFUNDED, tenant=txn.tenant,
                source_event_id=f"payment_refunded:{txn.public_id}",
                entity_type="PAYMENT_TRANSACTION", entity_id=str(txn.public_id), action_type="VIEW_PAYMENT",
                context={"currency": txn.currency, "amount": str(txn.amount)},
            )
        )


# ---------------------------------------------------------------------------
# Purchasing (spec sections 14-15)
# ---------------------------------------------------------------------------

@receiver(post_save, sender="purchasing.PurchaseOrder")
def _on_purchase_order_saved(sender, instance, update_fields=None, **kwargs):
    if _transitioned_to(update_fields, instance, "submitted"):
        _safe(_handle_po_submitted, instance=instance)
    elif _transitioned_to(update_fields, instance, "approved") or _transitioned_to(update_fields, instance, "cancelled"):
        _safe(_handle_po_left_submitted, instance=instance)
    if _transitioned_to(update_fields, instance, "cancelled"):
        _safe(_handle_po_cancelled, instance=instance)


def _handle_po_submitted(po):
    emit_event(
        NotificationEvent(
            notification_type=NotificationType.PURCHASE_APPROVAL_REQUIRED, tenant=po.tenant,
            dedup_key=f"purchase_approval:{po.public_id}",
            entity_type="PURCHASE_ORDER", entity_id=str(po.public_id), action_type="VIEW_PURCHASE_ORDER",
            context={"po_number": po.po_number},
            exclude_user_ids={po.submitted_by_id} if po.submitted_by_id else frozenset(),
        )
    )


def _handle_po_left_submitted(po):
    resolve_by_dedup_key(tenant=po.tenant, dedup_key=f"purchase_approval:{po.public_id}")


def _handle_po_cancelled(po):
    emit_event(
        NotificationEvent(
            notification_type=NotificationType.PURCHASE_CANCELLED, tenant=po.tenant,
            source_event_id=f"purchase_cancelled:{po.public_id}",
            entity_type="PURCHASE_ORDER", entity_id=str(po.public_id), action_type="VIEW_PURCHASE_ORDER",
            context={"po_number": po.po_number},
        )
    )


@receiver(post_save, sender="purchasing.GoodsReceipt")
def _on_goods_receipt_saved(sender, instance, update_fields=None, **kwargs):
    if _transitioned_to(update_fields, instance, "posted"):
        _safe(_handle_goods_receipt_posted, instance=instance)


def _handle_goods_receipt_posted(receipt):
    emit_event(
        NotificationEvent(
            notification_type=NotificationType.PURCHASE_RECEIVED, tenant=receipt.tenant,
            source_event_id=f"purchase_received:{receipt.public_id}",
            entity_type="GOODS_RECEIPT", entity_id=str(receipt.public_id), action_type="VIEW_GOODS_RECEIPT",
            context={"receipt_number": receipt.receipt_number, "po_number": receipt.purchase_order.po_number},
        )
    )


# ---------------------------------------------------------------------------
# Returns (spec section 19)
# ---------------------------------------------------------------------------

@receiver(post_save, sender="returns.SalesReturn")
def _on_sales_return_saved(sender, instance, update_fields=None, **kwargs):
    if _transitioned_to(update_fields, instance, "requested"):
        _safe(_handle_return_requested, instance=instance)
    elif any(_transitioned_to(update_fields, instance, s) for s in ("approved", "rejected", "cancelled")):
        _safe(_handle_return_left_requested, instance=instance)
    if _transitioned_to(update_fields, instance, "completed"):
        _safe(_handle_return_completed, instance=instance)


def _handle_return_requested(sales_return):
    context = {"return_number": sales_return.return_number, "currency": sales_return.tenant.currency, "amount": str(sales_return.total_refund_amount)}
    emit_event(
        NotificationEvent(
            notification_type=NotificationType.RETURN_APPROVAL_REQUIRED, tenant=sales_return.tenant,
            dedup_key=f"return_approval:{sales_return.public_id}",
            entity_type="SALES_RETURN", entity_id=str(sales_return.public_id), action_type="VIEW_RETURN", context=context,
        )
    )
    emit_event(
        NotificationEvent(
            notification_type=NotificationType.HIGH_VALUE_RETURN, tenant=sales_return.tenant,
            dedup_key=f"high_value_return:{sales_return.public_id}",
            entity_type="SALES_RETURN", entity_id=str(sales_return.public_id), action_type="VIEW_RETURN", context=context,
            metric_value=sales_return.total_refund_amount,
        )
    )


def _handle_return_left_requested(sales_return):
    resolve_by_dedup_key(tenant=sales_return.tenant, dedup_key=f"return_approval:{sales_return.public_id}")
    resolve_by_dedup_key(tenant=sales_return.tenant, dedup_key=f"high_value_return:{sales_return.public_id}")


def _handle_return_completed(sales_return):
    emit_event(
        NotificationEvent(
            notification_type=NotificationType.REFUND_COMPLETED, tenant=sales_return.tenant,
            source_event_id=f"refund_completed:{sales_return.public_id}",
            entity_type="SALES_RETURN", entity_id=str(sales_return.public_id), action_type="VIEW_RETURN",
            context={"return_number": sales_return.return_number},
        )
    )


# ---------------------------------------------------------------------------
# Expenses (spec section 21)
# ---------------------------------------------------------------------------

@receiver(post_save, sender="expenses.Expense")
def _on_expense_saved(sender, instance, update_fields=None, **kwargs):
    if _transitioned_to(update_fields, instance, "submitted"):
        _safe(_handle_expense_submitted, instance=instance)
    elif _transitioned_to(update_fields, instance, "approved"):
        _safe(_handle_expense_resolved, instance=instance)
        _safe(_handle_expense_approved, instance=instance)
    elif _transitioned_to(update_fields, instance, "rejected"):
        _safe(_handle_expense_resolved, instance=instance)
        _safe(_handle_expense_rejected, instance=instance)
    elif _transitioned_to(update_fields, instance, "cancelled"):
        _safe(_handle_expense_resolved, instance=instance)


def _handle_expense_submitted(expense):
    emit_event(
        NotificationEvent(
            notification_type=NotificationType.EXPENSE_APPROVAL_REQUIRED, tenant=expense.business.tenant,
            dedup_key=f"expense_approval:{expense.public_id}",
            entity_type="EXPENSE", entity_id=str(expense.public_id), action_type="VIEW_EXPENSE",
            context={"expense_number": expense.expense_number},
            exclude_user_ids={expense.submitted_by_id} if expense.submitted_by_id else frozenset(),
        )
    )


def _handle_expense_resolved(expense):
    resolve_by_dedup_key(tenant=expense.business.tenant, dedup_key=f"expense_approval:{expense.public_id}")


def _handle_expense_approved(expense):
    if not expense.submitted_by_id:
        return
    emit_event(
        NotificationEvent(
            notification_type=NotificationType.EXPENSE_APPROVED, tenant=expense.business.tenant,
            source_event_id=f"expense_approved:{expense.public_id}",
            entity_type="EXPENSE", entity_id=str(expense.public_id), action_type="VIEW_EXPENSE",
            context={"expense_number": expense.expense_number},
            recipient_ids=[expense.submitted_by_id],
        )
    )


def _handle_expense_rejected(expense):
    if not expense.submitted_by_id:
        return
    emit_event(
        NotificationEvent(
            notification_type=NotificationType.EXPENSE_REJECTED, tenant=expense.business.tenant,
            source_event_id=f"expense_rejected:{expense.public_id}",
            entity_type="EXPENSE", entity_id=str(expense.public_id), action_type="VIEW_EXPENSE",
            context={"expense_number": expense.expense_number, "reason": expense.rejection_reason or ""},
            recipient_ids=[expense.submitted_by_id],
        )
    )


# ---------------------------------------------------------------------------
# Security (spec section 24) — self-notification only; see module docstring
# in constants.py for why loyalty/customer-facing types are NOT wired here.
# ---------------------------------------------------------------------------

FAILED_LOGIN_THRESHOLD = 5


@receiver(post_save, sender="accounts.LoginEvent")
def _on_login_event_saved(sender, instance, **kwargs):
    if not instance.success:
        _safe(_handle_login_failure, instance=instance)


def _handle_login_failure(login_event):
    if login_event.user_id is None:
        return  # an unknown email — nobody's account to notify

    recent = list(
        login_event.user.login_events.order_by("-created_at").values_list("success", flat=True)[:FAILED_LOGIN_THRESHOLD]
    )
    if len(recent) < FAILED_LOGIN_THRESHOLD or any(recent):
        return  # fewer than the threshold, or a success is mixed in — not a streak

    from apps.tenants.models import Tenant

    today = timezone.localdate()
    for tenant in Tenant.objects.for_user(login_event.user):
        emit_event(
            NotificationEvent(
                notification_type=NotificationType.SECURITY_ALERT, tenant=tenant,
                source_event_id=f"security_alert:failed_login:{login_event.user_id}:{today.isoformat()}",
                entity_type="USER", entity_id=str(login_event.user.public_id), action_type="VIEW_SECURITY_SETTINGS",
                context={"security_message": f"{FAILED_LOGIN_THRESHOLD} consecutive failed login attempts were detected on your account."},
                recipient_ids=[login_event.user_id],
            )
        )


@receiver(post_save, sender="accounts.User")
def _on_user_saved(sender, instance, update_fields=None, **kwargs):
    if update_fields and "password" in update_fields:
        _safe(_handle_password_changed, instance=instance)


def _handle_password_changed(user):
    from apps.tenants.models import Tenant

    for tenant in Tenant.objects.for_user(user):
        emit_event(
            NotificationEvent(
                notification_type=NotificationType.SECURITY_ALERT, tenant=tenant,
                source_event_id=f"security_alert:password_changed:{user.pk}:{user.updated_at.isoformat()}",
                entity_type="USER", entity_id=str(user.public_id), action_type="VIEW_SECURITY_SETTINGS",
                context={"security_message": "Your account password was changed."},
                recipient_ids=[user.pk],
            )
        )

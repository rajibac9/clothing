"""
Core stock-changing operations (Phase 08 spec sections 10, 14-16, 25-27,
42-43). This is the ONLY code path allowed to touch
InventoryBalance.on_hand_quantity/reserved_quantity — a serializer or
view must never set either directly (spec section 41); every change
here happens alongside a StockMovement row in the same transaction
(spec section 10's core invariant).
"""

import logging

from django.db import IntegrityError, transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from ..models import InventoryBalance, InventoryItem, InventorySettings, StockMovement, StockMovementType
from ..validators import validate_quantity_precision

logger = logging.getLogger("erpfornepal.inventory")


def get_or_create_item(*, product, variant=None):
    """The one place a (product, variant) pair becomes an InventoryItem
    (Phase 08 spec section 5). `product` is required even when `variant`
    is given, so a caller can never accidentally look an item up by
    variant alone and skip the "variant belongs to this product" check."""
    if variant is not None and variant.product_id != product.id:
        raise ApplicationError("This variant does not belong to the given product.")
    item, _created = InventoryItem.objects.get_or_create(product=product, variant=variant)
    return item


def _default_negative_stock_policy(tenant):
    settings_row = InventorySettings.objects.filter(tenant=tenant).first()
    return bool(settings_row and settings_row.default_allow_negative_stock)


def get_or_create_balance(*, warehouse, item, for_update=False):
    """Tenant-isolation is enforced HERE, not left to the caller (spec
    section 4): a warehouse and item from different tenants can never
    produce a balance row, regardless of what validated the caller's own
    inputs. `for_update` should be True for every stock-CHANGING
    operation (spec sections 11-12) — locking the row before reading its
    current quantity is what makes concurrent operations serialize
    safely instead of racing."""
    tenant = warehouse.business.tenant
    if item.product.tenant_id != tenant.id:
        raise ApplicationError("This warehouse and inventory item belong to different tenants.")

    qs = InventoryBalance.objects.filter(warehouse=warehouse, item=item)
    if for_update:
        qs = qs.select_for_update()
    balance = qs.first()
    if balance is not None:
        return balance

    try:
        with transaction.atomic():
            balance = InventoryBalance(
                warehouse=warehouse, item=item, allow_negative_stock=_default_negative_stock_policy(tenant)
            )
            balance.full_clean()
            balance.save()
    except IntegrityError:
        # Lost a race with a concurrent request creating the same
        # (warehouse, item) balance — fetch the row it created instead
        # of failing (the nested atomic() above is its own savepoint, so
        # this doesn't poison the caller's outer transaction).
        qs = InventoryBalance.objects.filter(warehouse=warehouse, item=item)
        if for_update:
            qs = qs.select_for_update()
        balance = qs.get()
    return balance


def _existing_movement_for_key(tenant, idempotency_key):
    """Idempotency (spec section 43): checked BEFORE any balance
    mutation, so a retried request with the same key is a safe no-op
    replay rather than a second posting."""
    if not idempotency_key:
        return None
    return StockMovement.objects.filter(tenant=tenant, idempotency_key=idempotency_key).first()


def _post_movement(
    *,
    tenant,
    warehouse,
    item,
    balance,
    movement_type,
    quantity,
    unit=None,
    reference_type="",
    reference_id="",
    reason="",
    notes="",
    performed_by=None,
    occurred_at=None,
    idempotency_key="",
):
    """
    The one place a StockMovement row is created AND the corresponding
    InventoryBalance field is updated — always together, inside the
    caller's already-open, already-locked transaction (spec sections 10,
    42). `quantity` is a signed delta; whether it lands on
    on_hand_quantity or reserved_quantity is determined entirely by
    `movement_type` (see StockMovementType.on_hand_types()/reserved_types()).
    """
    movement = StockMovement(
        tenant=tenant,
        warehouse=warehouse,
        item=item,
        unit=unit or item.product.unit,
        movement_type=movement_type,
        quantity=quantity,
        reference_type=reference_type,
        reference_id=reference_id,
        reason=reason,
        notes=notes,
        performed_by=performed_by,
        occurred_at=occurred_at or timezone.now(),
        idempotency_key=idempotency_key,
    )
    movement.full_clean(exclude=["tenant"])
    movement.save()

    if movement.affects_on_hand:
        balance.on_hand_quantity = balance.on_hand_quantity + quantity
        balance.save(update_fields=["on_hand_quantity", "updated_at"])
    else:
        balance.reserved_quantity = balance.reserved_quantity + quantity
        balance.save(update_fields=["reserved_quantity", "updated_at"])
    return movement


def _validate_outgoing(balance, quantity):
    """Negative-stock policy (spec section 13) — the ONLY place it's
    consulted, at the exact moment stock is actually being reduced."""
    if balance.allow_negative_stock:
        return
    if balance.on_hand_quantity - quantity < 0:
        raise ApplicationError("Insufficient stock: this warehouse does not have enough on-hand quantity.")


@transaction.atomic
def create_opening_stock(
    *, warehouse, product=None, variant=None, quantity, performed_by=None, reason="", notes="", occurred_at=None, idempotency_key=""
):
    item = get_or_create_item(product=product or (variant.product if variant else None), variant=variant)
    tenant = warehouse.business.tenant

    existing = _existing_movement_for_key(tenant, idempotency_key)
    if existing is not None:
        return existing, InventoryBalance.objects.get(warehouse=warehouse, item=item)

    if quantity <= 0:
        raise ApplicationError("Opening stock quantity must be greater than zero.")
    validate_quantity_precision(quantity, item.unit)

    balance = get_or_create_balance(warehouse=warehouse, item=item, for_update=True)
    if StockMovement.objects.filter(warehouse=warehouse, item=item, movement_type=StockMovementType.OPENING).exists():
        raise ApplicationError("Opening stock has already been recorded for this item at this warehouse.")

    movement = _post_movement(
        tenant=tenant,
        warehouse=warehouse,
        item=item,
        balance=balance,
        movement_type=StockMovementType.OPENING,
        quantity=quantity,
        reference_type="opening_stock",
        reason=reason or "Opening stock",
        notes=notes,
        performed_by=performed_by,
        occurred_at=occurred_at,
        idempotency_key=idempotency_key,
    )
    logger.info("inventory.opening_stock_created", extra={"item_id": item.pk, "warehouse_id": warehouse.pk})
    return movement, balance


@transaction.atomic
def receive_stock(
    *, warehouse, product=None, variant=None, quantity, performed_by=None, reference_type="", reference_id="", reason="", notes="", occurred_at=None, idempotency_key=""
):
    """Generic receiving (spec section 15) — NOT the Purchasing module.
    A future Purchasing phase calls this same function rather than
    duplicating the balance-update logic."""
    item = get_or_create_item(product=product or (variant.product if variant else None), variant=variant)
    tenant = warehouse.business.tenant

    existing = _existing_movement_for_key(tenant, idempotency_key)
    if existing is not None:
        return existing, InventoryBalance.objects.get(warehouse=warehouse, item=item)

    if quantity <= 0:
        raise ApplicationError("Received quantity must be greater than zero.")
    validate_quantity_precision(quantity, item.unit)

    balance = get_or_create_balance(warehouse=warehouse, item=item, for_update=True)
    movement = _post_movement(
        tenant=tenant,
        warehouse=warehouse,
        item=item,
        balance=balance,
        movement_type=StockMovementType.RECEIPT,
        quantity=quantity,
        reference_type=reference_type or "receiving",
        reference_id=reference_id,
        reason=reason,
        notes=notes,
        performed_by=performed_by,
        occurred_at=occurred_at,
        idempotency_key=idempotency_key,
    )
    logger.info("inventory.stock_received", extra={"item_id": item.pk, "warehouse_id": warehouse.pk, "quantity": str(quantity)})
    return movement, balance


@transaction.atomic
def sell_stock(
    *, warehouse, product=None, variant=None, quantity, performed_by=None, reference_type="", reference_id="", reason="", notes="", occurred_at=None, idempotency_key=""
):
    """Generic stock decrease for a completed sale (Phase 12 spec
    section 30) — NOT the Sales module's own logic; a future POS/
    e-commerce phase calls this same function too, exactly like
    `receive_stock()` is Purchasing's one integration point. Never an
    `ADJUSTMENT_OUT` — a sale is a normal, expected business event, not
    a correction (see StockMovementType.SALE's own comment). Respects
    the negative-stock policy exactly like `adjust_stock(direction="out")`."""
    item = get_or_create_item(product=product or (variant.product if variant else None), variant=variant)
    tenant = warehouse.business.tenant

    existing = _existing_movement_for_key(tenant, idempotency_key)
    if existing is not None:
        return existing, InventoryBalance.objects.get(warehouse=warehouse, item=item)

    if quantity <= 0:
        raise ApplicationError("Sale quantity must be greater than zero.")
    validate_quantity_precision(quantity, item.unit)

    balance = get_or_create_balance(warehouse=warehouse, item=item, for_update=True)
    _validate_outgoing(balance, quantity)

    movement = _post_movement(
        tenant=tenant,
        warehouse=warehouse,
        item=item,
        balance=balance,
        movement_type=StockMovementType.SALE,
        quantity=-quantity,
        reference_type=reference_type or "sale",
        reference_id=reference_id,
        reason=reason,
        notes=notes,
        performed_by=performed_by,
        occurred_at=occurred_at,
        idempotency_key=idempotency_key,
    )
    logger.info("inventory.stock_sold", extra={"item_id": item.pk, "warehouse_id": warehouse.pk, "quantity": str(quantity)})
    return movement, balance


@transaction.atomic
def return_stock(
    *, warehouse, product=None, variant=None, quantity, performed_by=None, reference_type="", reference_id="", reason="", notes="", occurred_at=None, idempotency_key=""
):
    """Generic stock increase for a RESTOCKABLE customer return (Phase 15
    spec) — NOT the Returns module's own logic; called from
    `apps.returns.services` exactly like `sell_stock()` is Sales/POS's
    one integration point into this ledger. A dedicated `RETURN_IN`
    movement type (Development Rule 44's backward-compatible-extension
    pattern) rather than reusing `RECEIPT` — a customer return and a
    supplier receipt are different business events even though both
    increase on_hand the same way, and reporting/analytics need to tell
    them apart. Never called for a NON-restockable return line — the
    caller decides that, this function only ever adds stock back."""
    item = get_or_create_item(product=product or (variant.product if variant else None), variant=variant)
    tenant = warehouse.business.tenant

    existing = _existing_movement_for_key(tenant, idempotency_key)
    if existing is not None:
        return existing, InventoryBalance.objects.get(warehouse=warehouse, item=item)

    if quantity <= 0:
        raise ApplicationError("Returned quantity must be greater than zero.")
    validate_quantity_precision(quantity, item.unit)

    balance = get_or_create_balance(warehouse=warehouse, item=item, for_update=True)
    movement = _post_movement(
        tenant=tenant,
        warehouse=warehouse,
        item=item,
        balance=balance,
        movement_type=StockMovementType.RETURN_IN,
        quantity=quantity,
        reference_type=reference_type or "sales_return",
        reference_id=reference_id,
        reason=reason,
        notes=notes,
        performed_by=performed_by,
        occurred_at=occurred_at,
        idempotency_key=idempotency_key,
    )
    logger.info("inventory.stock_returned", extra={"item_id": item.pk, "warehouse_id": warehouse.pk, "quantity": str(quantity)})
    return movement, balance


@transaction.atomic
def adjust_stock(
    *, warehouse, direction, quantity, reason, product=None, variant=None, performed_by=None, notes="", occurred_at=None, idempotency_key=""
):
    """`direction`: "in" or "out" (spec section 16). A reason is always
    required — never an optional field for this operation."""
    if not reason:
        raise ApplicationError("A reason is required for every stock adjustment.")
    if quantity <= 0:
        raise ApplicationError("Adjustment quantity must be greater than zero.")
    if direction not in ("in", "out"):
        raise ApplicationError("direction must be 'in' or 'out'.")

    item = get_or_create_item(product=product or (variant.product if variant else None), variant=variant)
    tenant = warehouse.business.tenant

    existing = _existing_movement_for_key(tenant, idempotency_key)
    if existing is not None:
        return existing, InventoryBalance.objects.get(warehouse=warehouse, item=item)

    validate_quantity_precision(quantity, item.unit)
    balance = get_or_create_balance(warehouse=warehouse, item=item, for_update=True)

    if direction == "in":
        movement_type = StockMovementType.ADJUSTMENT_IN
        signed_quantity = quantity
    else:
        movement_type = StockMovementType.ADJUSTMENT_OUT
        _validate_outgoing(balance, quantity)
        signed_quantity = -quantity

    movement = _post_movement(
        tenant=tenant,
        warehouse=warehouse,
        item=item,
        balance=balance,
        movement_type=movement_type,
        quantity=signed_quantity,
        reference_type="adjustment",
        reason=reason,
        notes=notes,
        performed_by=performed_by,
        occurred_at=occurred_at,
        idempotency_key=idempotency_key,
    )
    logger.info("inventory.stock_adjusted", extra={"item_id": item.pk, "direction": direction, "quantity": str(quantity)})
    return movement, balance

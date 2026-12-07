from decimal import Decimal

from apps.inventory.services import create_opening_stock
from apps.payments.services import get_or_create_payment, process_payment
from apps.payments.tests.factories import system_cash_method
from apps.products.tests.factories import make_product  # noqa: F401
from apps.roles.tests.factories import add_member, make_superuser, make_user  # noqa: F401
from apps.returns.services import create_return_reason
from apps.sales.services import confirm_sales_order, create_sales_fulfillment, create_sales_order, post_sales_fulfillment
from apps.warehouses.tests.factories import make_business, make_tenant_with_owner_and_business, make_warehouse  # noqa: F401


def make_tenant_with_warehouse():
    tenant, owner, business = make_tenant_with_owner_and_business()
    warehouse = make_warehouse(business)
    return tenant, owner, business, warehouse


def make_fulfilled_sales_order(tenant, warehouse, product, quantity=Decimal("5"), unit_price=Decimal("20"), opening_stock=Decimal("100"), actor=None):
    """A fully CONFIRMED -> FULFILLED SalesOrder with ONE paid-in-full
    cash Payment — everything a return needs to exist against (an
    already-frozen SalesOrderLine + a settled PaymentTransaction to
    refund from)."""
    create_opening_stock(warehouse=warehouse, product=product, quantity=opening_stock)
    sales_order = create_sales_order(
        tenant=tenant,
        warehouse=warehouse,
        currency="NPR",
        lines=[{"product": product, "quantity": quantity, "unit_price": unit_price, "price_override_reason": "test setup"}],
        created_by=actor,
    )
    sales_order = confirm_sales_order(sales_order=sales_order, confirmed_by=actor)
    fulfillment = create_sales_fulfillment(
        tenant=tenant,
        sales_order=sales_order,
        warehouse=warehouse,
        fulfilled_by=actor,
        lines=[{"sales_order_line": line, "quantity": line.quantity} for line in sales_order.lines.all()],
    )
    post_sales_fulfillment(fulfillment=fulfillment, posted_by=actor)
    sales_order.refresh_from_db()

    payment = get_or_create_payment(tenant=tenant, sales_order=sales_order, created_by=actor)
    process_payment(payment=payment, payment_method=system_cash_method(), amount=sales_order.total_amount, created_by=actor)
    sales_order.refresh_from_db()
    return sales_order


def make_return_reason(tenant=None, name="Damaged Item", code=None, **fields):
    import uuid

    code = code or f"REASON-{uuid.uuid4().hex[:8].upper()}"
    return create_return_reason(tenant=tenant, name=name, code=code, **fields)


def system_damaged_reason():
    from apps.returns.models import ReturnReason

    return ReturnReason.objects.get(tenant__isnull=True, code="DAMAGED")


def system_wrong_item_reason():
    from apps.returns.models import ReturnReason

    return ReturnReason.objects.get(tenant__isnull=True, code="WRONG_ITEM")

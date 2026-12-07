from decimal import Decimal

from apps.products.tests.factories import make_product  # noqa: F401
from apps.roles.tests.factories import add_member, make_superuser, make_user  # noqa: F401
from apps.sales.services import create_sales_order
from apps.warehouses.tests.factories import make_business, make_tenant_with_owner_and_business, make_warehouse  # noqa: F401

from apps.payments.models import PaymentMethod
from apps.payments.services import create_payment_method, create_provider, get_or_create_payment


def make_tenant_with_warehouse():
    tenant, owner, business = make_tenant_with_owner_and_business()
    warehouse = make_warehouse(business)
    return tenant, owner, business, warehouse


def make_sales_order_with_total(tenant, warehouse, product, quantity=Decimal("2"), unit_price=Decimal("25"), **fields):
    fields.setdefault("currency", "NPR")
    return create_sales_order(
        tenant=tenant,
        warehouse=warehouse,
        # Always pass a reason — `product`'s default selling_price won't
        # necessarily match the `unit_price` a test asks for, and
        # add_sales_order_line() requires one whenever they differ.
        lines=[{"product": product, "quantity": quantity, "unit_price": unit_price, "price_override_reason": "test setup"}],
        **fields,
    )


def make_payment(tenant, sales_order, created_by=None):
    return get_or_create_payment(tenant=tenant, sales_order=sales_order, created_by=created_by)


def system_cash_method():
    return PaymentMethod.objects.get(tenant__isnull=True, code="CASH")


def system_card_method():
    return PaymentMethod.objects.get(tenant__isnull=True, code="CARD")


def make_custom_method(tenant, name="Custom Wallet", code="CUSTOM-WALLET", **fields):
    fields.setdefault("method_type", "other")
    fields.setdefault("requires_provider", False)
    return create_payment_method(tenant=tenant, name=name, code=code, **fields)


def make_provider(tenant, name="Test Gateway", code="TESTGW", **fields):
    fields.setdefault("provider_type", "generic")
    return create_provider(tenant=tenant, name=name, code=code, **fields)

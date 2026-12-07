from apps.branches.tests.factories import make_branch  # noqa: F401
from apps.customers.tests.factories import make_customer, make_customer_address  # noqa: F401
from apps.products.tests.factories import make_product, make_unit  # noqa: F401
from apps.products.tests.variant_factories import make_variant, make_variant_attribute  # noqa: F401
from apps.roles.tests.factories import add_member, make_superuser, make_user  # noqa: F401
from apps.sales.services import add_sales_order_line, create_sales_fulfillment, create_sales_order
from apps.warehouses.tests.factories import make_business, make_tenant_with_owner_and_business, make_warehouse  # noqa: F401


def make_tenant_with_warehouse():
    """Common setup: a tenant, its STORE_OWNER, a business profile, and
    one warehouse — everything a SalesOrder needs at minimum
    (customer/branch stay optional, per spec sections 7, 26)."""
    tenant, owner, business = make_tenant_with_owner_and_business()
    warehouse = make_warehouse(business)
    return tenant, owner, business, warehouse


def make_sales_order(tenant, warehouse, currency="NPR", lines=None, **fields):
    return create_sales_order(tenant=tenant, warehouse=warehouse, currency=currency, lines=lines or [], **fields)


def make_so_with_line(tenant, warehouse, product, quantity=None, unit_price=None, **fields):
    from decimal import Decimal

    quantity = quantity if quantity is not None else Decimal("10")
    so = make_sales_order(tenant, warehouse, **fields)
    line = add_sales_order_line(sales_order=so, product=product, quantity=quantity, unit_price=unit_price)
    return so, line


def make_sales_fulfillment(tenant, sales_order, lines, **fields):
    return create_sales_fulfillment(tenant=tenant, sales_order=sales_order, lines=lines, **fields)

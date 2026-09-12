from decimal import Decimal

from apps.branches.tests.factories import make_branch  # noqa: F401
from apps.customers.tests.factories import make_customer, make_customer_group  # noqa: F401
from apps.products.tests.factories import make_brand, make_category, make_product as _make_product  # noqa: F401
from apps.roles.tests.factories import add_member, make_superuser, make_user  # noqa: F401
from apps.warehouses.tests.factories import make_business, make_tenant_with_owner_and_business, make_warehouse  # noqa: F401

from apps.inventory.services import create_opening_stock
from apps.sales.services import add_sales_order_line, confirm_sales_order, create_sales_order


def make_tenant_with_business():
    tenant, owner, business = make_tenant_with_owner_and_business()
    return tenant, owner, business


def make_product(tenant, selling_price=Decimal("100"), cost_price=Decimal("40"), **fields):
    fields.setdefault("status", "active")
    return _make_product(tenant, selling_price=selling_price, cost_price=cost_price, **fields)


def make_stocked_product(tenant, warehouse, quantity=Decimal("1000"), **fields):
    product = make_product(tenant, **fields)
    create_opening_stock(warehouse=warehouse, product=product, quantity=quantity)
    return product


def make_confirmed_sale(tenant, warehouse, product, quantity=Decimal("1"), customer=None, branch=None, actor=None, applied_coupon_code="", **line_fields):
    so = create_sales_order(tenant=tenant, warehouse=warehouse, branch=branch, currency="NPR", customer=customer, applied_coupon_code=applied_coupon_code)
    add_sales_order_line(sales_order=so, product=product, quantity=quantity, **line_fields)
    return confirm_sales_order(sales_order=so, confirmed_by=actor)

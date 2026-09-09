from decimal import Decimal

from apps.branches.tests.factories import make_branch  # noqa: F401
from apps.customers.tests.factories import make_customer  # noqa: F401
from apps.products.tests.factories import make_product as _make_product  # noqa: F401
from apps.roles.tests.factories import add_member, make_superuser, make_user  # noqa: F401
from apps.warehouses.tests.factories import make_business, make_tenant_with_owner_and_business, make_warehouse  # noqa: F401

from apps.pos.services import create_cart, create_register, open_session


def make_product(tenant, **fields):
    """POS never sells a DRAFT product (spec section 14) — every prior
    phase's own line-adding services never checked `status` at all, so
    `apps.products.tests.factories.make_product`'s own DRAFT default
    never mattered to them. POS is the first to require ACTIVE, so this
    wrapper is the one place that default gets overridden for this
    app's tests."""
    fields.setdefault("status", "active")
    return _make_product(tenant, **fields)


def make_tenant_with_register():
    """Common setup: a tenant, its STORE_OWNER, a business profile, one
    branch, one warehouse, and one active POS register."""
    tenant, owner, business = make_tenant_with_owner_and_business()
    branch = make_branch(business)
    warehouse = make_warehouse(business, branch=branch)
    register = create_register(business=business, branch=branch, warehouse=warehouse, name="Register 1", code="REG-01")
    return tenant, owner, business, branch, warehouse, register


def make_session(tenant, register, cashier, opening_cash=Decimal("100"), **fields):
    return open_session(tenant=tenant, register=register, cashier=cashier, opening_cash=opening_cash, **fields)


def make_cart(tenant, session, customer=None, created_by=None, **fields):
    return create_cart(tenant=tenant, session=session, customer=customer, created_by=created_by, **fields)

from decimal import Decimal

from apps.branches.tests.factories import make_branch  # noqa: F401
from apps.customers.tests.factories import make_customer, make_customer_group  # noqa: F401
from apps.products.tests.factories import make_product as _make_product  # noqa: F401
from apps.roles.tests.factories import add_member, assign_role_obj, make_superuser, make_user  # noqa: F401
from apps.warehouses.tests.factories import make_business, make_tenant_with_owner_and_business, make_warehouse  # noqa: F401

from apps.loyalty.services import create_loyalty_program, create_loyalty_tier, enroll_customer


def make_tenant_with_business():
    tenant, owner, business = make_tenant_with_owner_and_business()
    return tenant, owner, business


def make_product(tenant, selling_price=Decimal("100"), **fields):
    fields.setdefault("status", "active")
    return _make_product(tenant, selling_price=selling_price, **fields)


def make_loyalty_program(
    tenant, business, *, name="Test Rewards", code="TESTREWARDS", currency="NPR",
    points_per_currency_unit=Decimal("1"), redemption_value_per_point=Decimal("0.01"), created_by=None, **fields,
):
    return create_loyalty_program(
        tenant=tenant, business=business, name=name, code=code, currency=currency,
        points_per_currency_unit=points_per_currency_unit, redemption_value_per_point=redemption_value_per_point,
        created_by=created_by, **fields,
    )


def make_loyalty_tier(program, *, name="Silver", code="SILVER", minimum_lifetime_points=0, points_multiplier=Decimal("1.00"), **fields):
    return create_loyalty_tier(program=program, name=name, code=code, minimum_lifetime_points=minimum_lifetime_points, points_multiplier=points_multiplier, **fields)


def make_loyalty_account(tenant, business, customer, program, created_by=None):
    return enroll_customer(tenant=tenant, business=business, customer=customer, program=program, created_by=created_by)

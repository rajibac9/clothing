from datetime import timedelta
from decimal import Decimal

from django.utils import timezone

from apps.branches.tests.factories import make_branch  # noqa: F401
from apps.customers.tests.factories import make_customer, make_customer_group  # noqa: F401
from apps.products.tests.factories import make_brand, make_category, make_product as _make_product  # noqa: F401
from apps.roles.tests.factories import add_member, assign_role_obj, make_superuser, make_user  # noqa: F401
from apps.warehouses.tests.factories import make_business, make_tenant_with_owner_and_business, make_warehouse  # noqa: F401

from apps.promotions.services import create_coupon, create_promotion

NOW = timezone.now()


def make_tenant_with_business():
    tenant, owner, business = make_tenant_with_owner_and_business()
    return tenant, owner, business


def make_product(tenant, selling_price=Decimal("100"), **fields):
    fields.setdefault("status", "active")
    return _make_product(tenant, selling_price=selling_price, **fields)


def make_promotion(
    tenant,
    business,
    *,
    name="Test Promotion",
    promotion_type="percentage_discount",
    percentage=Decimal("10"),
    fixed_amount=None,
    currency="NPR",
    start_at=None,
    end_at=None,
    created_by=None,
    **fields,
):
    start_at = start_at or (NOW - timedelta(days=1))
    kwargs = dict(
        tenant=tenant, business=business, name=name, promotion_type=promotion_type, currency=currency,
        start_at=start_at, end_at=end_at, created_by=created_by,
    )
    if promotion_type == "percentage_discount":
        kwargs["percentage"] = percentage
    elif promotion_type == "fixed_amount_discount":
        kwargs["fixed_amount"] = fixed_amount or Decimal("10")
    kwargs.update(fields)
    return create_promotion(**kwargs)


def make_coupon(promotion, code="SAVE10", created_by=None, **fields):
    return create_coupon(promotion=promotion, code=code, created_by=created_by, **fields)

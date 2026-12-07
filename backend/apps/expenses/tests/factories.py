from decimal import Decimal

from apps.branches.tests.factories import make_branch  # noqa: F401
from apps.payments.tests.factories import system_cash_method  # noqa: F401
from apps.roles.tests.factories import add_member, make_superuser, make_user  # noqa: F401
from apps.suppliers.tests.factories import make_supplier  # noqa: F401
from apps.warehouses.tests.factories import make_business, make_tenant_with_owner_and_business, make_warehouse  # noqa: F401

from apps.expenses.services import create_expense, create_expense_category, create_expense_payee


def make_tenant_with_business():
    tenant, owner, business = make_tenant_with_owner_and_business()
    return tenant, owner, business


def make_category(tenant, name="Rent", code=None, **fields):
    import uuid

    code = code or f"CAT-{uuid.uuid4().hex[:8].upper()}"
    return create_expense_category(tenant=tenant, name=name, code=code, **fields)


def make_payee(tenant, name="Acme Landlord", **fields):
    return create_expense_payee(tenant=tenant, name=name, **fields)


def make_expense(tenant, business, category=None, subtotal=Decimal("100"), created_by=None, **fields):
    category = category or make_category(tenant)
    fields.setdefault("expense_date", "2026-01-15")
    fields.setdefault("currency", "NPR")
    return create_expense(tenant=tenant, business=business, category=category, subtotal=subtotal, created_by=created_by, **fields)

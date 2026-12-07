from apps.branches.tests.factories import make_branch  # noqa: F401
from apps.roles.tests.factories import add_member, make_superuser, make_user  # noqa: F401
from apps.warehouses.tests.factories import make_business, make_tenant_with_owner_and_business, make_warehouse  # noqa: F401

from apps.employees.services import create_department, create_employee, create_job_position


def make_tenant_with_business():
    tenant, owner, business = make_tenant_with_owner_and_business()
    return tenant, owner, business


def make_department(business, name="Sales", code=None, **fields):
    import uuid

    code = code or f"DEPT-{uuid.uuid4().hex[:8].upper()}"
    return create_department(business=business, name=name, code=code, **fields)


def make_position(business, name="Sales Associate", code=None, **fields):
    import uuid

    code = code or f"POS-{uuid.uuid4().hex[:8].upper()}"
    return create_job_position(business=business, name=name, code=code, **fields)


def make_employee(tenant, business, first_name="Jane", last_name="Doe", hire_date="2026-01-01", created_by=None, **fields):
    return create_employee(
        tenant=tenant, business=business, first_name=first_name, last_name=last_name, hire_date=hire_date,
        created_by=created_by, **fields,
    )

from apps.customers.services import add_customer_address, create_customer, create_customer_group
from apps.roles.tests.factories import add_member, make_superuser, make_tenant, make_user  # noqa: F401


def make_tenant_with_owner():
    owner = make_user()
    tenant = make_tenant(owner=owner)
    add_member(tenant, owner, role_codes=["STORE_OWNER"])
    return tenant, owner


def make_customer_group(tenant, name="VIP", code="VIP", **fields):
    return create_customer_group(tenant=tenant, name=name, code=code, **fields)


def make_customer(tenant, customer_type="individual", first_name="John", last_name="Doe", **fields):
    if customer_type == "business" and "company_name" not in fields:
        fields["company_name"] = "ABC Trading"
        first_name = ""
        last_name = ""
    return create_customer(tenant=tenant, customer_type=customer_type, first_name=first_name, last_name=last_name, **fields)


def make_customer_address(customer, **fields):
    return add_customer_address(customer=customer, **fields)

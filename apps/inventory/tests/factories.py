from apps.products.tests.factories import make_product, make_tenant_with_owner  # noqa: F401
from apps.products.tests.variant_factories import make_variant, make_variant_attribute  # noqa: F401
from apps.warehouses.tests.factories import (  # noqa: F401
    add_member,
    make_business,
    make_tenant_with_owner_and_business,
    make_warehouse,
)


def make_tenant_with_warehouse(warehouse_kwargs=None):
    """Common setup for inventory tests: a tenant, its STORE_OWNER,
    a business profile, and one warehouse."""
    tenant, owner, business = make_tenant_with_owner_and_business()
    warehouse = make_warehouse(business, **(warehouse_kwargs or {}))
    return tenant, owner, business, warehouse

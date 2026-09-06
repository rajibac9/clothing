from apps.branches.tests.factories import make_branch  # noqa: F401
from apps.businesses.tests.factories import make_business, make_tenant_with_owner_and_business  # noqa: F401
from apps.roles.tests.factories import add_member, make_superuser, make_tenant, make_user  # noqa: F401
from apps.warehouses.services import WarehouseService


def make_warehouse(business, name="Main Warehouse", **fields):
    return WarehouseService.create_warehouse(business=business, name=name, **fields)

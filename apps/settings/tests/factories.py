from apps.roles.tests.factories import add_member, make_superuser, make_user  # noqa: F401
from apps.warehouses.tests.factories import make_tenant_with_owner_and_business, make_warehouse  # noqa: F401


def make_tenant_with_business():
    return make_tenant_with_owner_and_business()

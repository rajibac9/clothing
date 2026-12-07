from apps.branches.services import BranchService
from apps.businesses.tests.factories import make_business, make_tenant_with_owner_and_business  # noqa: F401
from apps.roles.tests.factories import add_member, make_superuser, make_tenant, make_user  # noqa: F401


def make_branch(business, name="Kathmandu Branch", **fields):
    return BranchService.create_branch(business=business, name=name, **fields)

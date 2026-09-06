from apps.products.services import BrandService, CategoryService, ProductService, UnitService
from apps.roles.tests.factories import add_member, make_superuser, make_tenant, make_user  # noqa: F401


def make_category(tenant, name="Electronics", **fields):
    return CategoryService.create_category(tenant=tenant, name=name, **fields)


def make_brand(tenant, name="Samsung", **fields):
    return BrandService.create_brand(tenant=tenant, name=name, **fields)


def make_unit(tenant, code="ROLL", name="Roll", **fields):
    return UnitService.create_unit(tenant=tenant, code=code, name=name, **fields)


def make_product(tenant, name="Galaxy Phone", sku=None, **fields):
    import uuid

    sku = sku or f"SKU-{uuid.uuid4().hex[:8].upper()}"
    return ProductService.create_product(tenant=tenant, name=name, sku=sku, **fields)


def make_tenant_with_owner():
    owner = make_user()
    tenant = make_tenant(owner=owner)
    add_member(tenant, owner, role_codes=["STORE_OWNER"])
    return tenant, owner

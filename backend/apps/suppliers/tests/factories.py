from apps.products.tests.factories import make_product, make_tenant_with_owner  # noqa: F401
from apps.products.tests.variant_factories import make_variant, make_variant_attribute  # noqa: F401
from apps.roles.tests.factories import add_member, make_user  # noqa: F401
from apps.suppliers.services import SupplierContactService, SupplierProductService, SupplierService


def make_supplier(tenant, name="ABC Trading", **fields):
    return SupplierService.create_supplier(tenant=tenant, name=name, **fields)


def make_contact(supplier, first_name="John", **fields):
    return SupplierContactService.add_contact(supplier=supplier, first_name=first_name, **fields)


def make_supplier_product(tenant, supplier, product=None, variant=None, **fields):
    return SupplierProductService.create_supplier_product(
        tenant=tenant, supplier=supplier, product=product, variant=variant, **fields
    )

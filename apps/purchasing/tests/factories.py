from apps.products.tests.factories import make_brand, make_category, make_product, make_unit  # noqa: F401
from apps.products.tests.variant_factories import make_variant, make_variant_attribute  # noqa: F401
from apps.purchasing.services import add_purchase_order_line, create_goods_receipt, create_purchase_order
from apps.roles.tests.factories import add_member, make_superuser, make_user  # noqa: F401
from apps.suppliers.tests.factories import make_contact, make_supplier, make_supplier_product  # noqa: F401
from apps.warehouses.tests.factories import make_business, make_tenant_with_owner_and_business, make_warehouse  # noqa: F401


def make_tenant_with_supplier_and_warehouse():
    """Common setup: a tenant, its STORE_OWNER, a business profile, one
    warehouse, and one supplier — everything a PurchaseOrder needs."""
    tenant, owner, business = make_tenant_with_owner_and_business()
    warehouse = make_warehouse(business)
    supplier = make_supplier(tenant)
    return tenant, owner, business, warehouse, supplier


def make_purchase_order(tenant, supplier, warehouse, lines=None, **fields):
    return create_purchase_order(tenant=tenant, supplier=supplier, warehouse=warehouse, lines=lines or [], **fields)


def make_po_with_line(tenant, supplier, warehouse, product, quantity=None, unit_cost=None, supplier_product=None, **fields):
    from decimal import Decimal

    quantity = quantity if quantity is not None else Decimal("10")
    unit_cost = unit_cost if unit_cost is not None else Decimal("5")
    po = make_purchase_order(tenant, supplier, warehouse, **fields)
    line = add_purchase_order_line(
        purchase_order=po, product=product, quantity=quantity, unit_cost=unit_cost, supplier_product=supplier_product
    )
    return po, line


def make_goods_receipt(tenant, purchase_order, lines, **fields):
    return create_goods_receipt(tenant=tenant, purchase_order=purchase_order, lines=lines, **fields)

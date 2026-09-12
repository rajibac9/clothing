"""
Shared "never trust a client-supplied id" resolution helpers
(Development Rule 12) for report filters — every one of these validates
the referenced row actually belongs to the CURRENT tenant before a
selector ever uses it, exactly mirroring every other app's own
resolvers.py in this project.
"""

from django.shortcuts import get_object_or_404

from apps.branches.models import Branch
from apps.businesses.models import BusinessProfile
from apps.customers.models import Customer
from apps.employees.models import Employee
from apps.products.models import Brand, Category, Product
from apps.suppliers.models import Supplier
from apps.warehouses.models import Warehouse


def resolve_business(tenant):
    return get_object_or_404(BusinessProfile, tenant=tenant)


def resolve_branch(tenant, branch_id):
    if not branch_id:
        return None
    return get_object_or_404(Branch.objects.for_tenant(tenant), public_id=branch_id)


def resolve_warehouse(tenant, warehouse_id):
    if not warehouse_id:
        return None
    return get_object_or_404(Warehouse.objects.for_tenant(tenant), public_id=warehouse_id)


def resolve_category(tenant, category_id):
    if not category_id:
        return None
    return get_object_or_404(Category.objects.for_tenant(tenant), public_id=category_id)


def resolve_brand(tenant, brand_id):
    if not brand_id:
        return None
    return get_object_or_404(Brand.objects.for_tenant(tenant), public_id=brand_id)


def resolve_product(tenant, product_id):
    if not product_id:
        return None
    return get_object_or_404(Product.objects.for_tenant(tenant), public_id=product_id)


def resolve_customer(tenant, customer_id):
    if not customer_id:
        return None
    return get_object_or_404(Customer.objects.for_tenant(tenant), public_id=customer_id)


def resolve_supplier(tenant, supplier_id):
    if not supplier_id:
        return None
    return get_object_or_404(Supplier.objects.for_tenant(tenant), public_id=supplier_id)


def resolve_employee(tenant, employee_id):
    if not employee_id:
        return None
    return get_object_or_404(Employee.objects.for_tenant(tenant), public_id=employee_id)

"""
Shared "never trust a client-supplied id" resolution helpers
(Development Rule 12), mirroring apps.payments.resolvers /
apps.returns.resolvers exactly.

`resolve_business()` never takes a client-supplied id at all — like
every POS resolver already does (`apps.pos.views.resolvers.
resolve_business`), a tenant has at most one `BusinessProfile` in this
project today, so an Expense's `business` is always auto-resolved from
the authenticated tenant context, never chosen by the client body.
"""

from django.db.models import Q
from django.shortcuts import get_object_or_404

from apps.accounts.models import User
from apps.branches.models import Branch
from apps.businesses.models import BusinessProfile
from apps.payments.models import PaymentMethod
from apps.suppliers.models import Supplier
from apps.warehouses.models import Warehouse

from .models import ExpenseCategory, ExpensePayee


def resolve_business(tenant):
    return get_object_or_404(BusinessProfile, tenant=tenant)


def resolve_category(tenant, category_id):
    return get_object_or_404(ExpenseCategory.objects.for_tenant(tenant), public_id=category_id)


def resolve_payee(tenant, payee_id):
    if not payee_id:
        return None
    return get_object_or_404(ExpensePayee.objects.for_tenant(tenant), public_id=payee_id)


def resolve_supplier(tenant, supplier_id):
    if not supplier_id:
        return None
    return get_object_or_404(Supplier.objects.for_tenant(tenant), public_id=supplier_id)


def resolve_branch(tenant, branch_id):
    if not branch_id:
        return None
    return get_object_or_404(Branch.objects.for_tenant(tenant), public_id=branch_id)


def resolve_warehouse(tenant, warehouse_id):
    if not warehouse_id:
        return None
    return get_object_or_404(Warehouse.objects.for_tenant(tenant), public_id=warehouse_id)


def resolve_employee(employee_id):
    if not employee_id:
        return None
    return get_object_or_404(User, public_id=employee_id)


def resolve_payment_method(tenant, payment_method_id):
    if not payment_method_id:
        return None
    return get_object_or_404(PaymentMethod.objects.filter(Q(tenant__isnull=True) | Q(tenant=tenant)), public_id=payment_method_id)

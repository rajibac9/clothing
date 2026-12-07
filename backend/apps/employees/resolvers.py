"""
Shared "never trust a client-supplied id" resolution helpers
(Development Rule 12), mirroring apps.expenses.resolvers exactly.
`resolve_business()` never takes a client-supplied id (a tenant has at
most one `BusinessProfile` today).
"""

from django.shortcuts import get_object_or_404

from apps.accounts.models import User
from apps.branches.models import Branch
from apps.businesses.models import BusinessProfile
from apps.warehouses.models import Warehouse

from .models import Department, Employee, JobPosition


def resolve_business(tenant):
    return get_object_or_404(BusinessProfile, tenant=tenant)


def resolve_employee(tenant, employee_id):
    if not employee_id:
        return None
    return get_object_or_404(Employee.objects.for_tenant(tenant), public_id=employee_id)


def resolve_department(tenant, department_id):
    if not department_id:
        return None
    return get_object_or_404(Department.objects.for_tenant(tenant), public_id=department_id)


def resolve_position(tenant, position_id):
    if not position_id:
        return None
    return get_object_or_404(JobPosition.objects.for_tenant(tenant), public_id=position_id)


def resolve_branch(tenant, branch_id):
    if not branch_id:
        return None
    return get_object_or_404(Branch.objects.for_tenant(tenant), public_id=branch_id)


def resolve_warehouse(tenant, warehouse_id):
    if not warehouse_id:
        return None
    return get_object_or_404(Warehouse.objects.for_tenant(tenant), public_id=warehouse_id)


def resolve_user(user_id):
    if not user_id:
        return None
    return get_object_or_404(User, public_id=user_id)

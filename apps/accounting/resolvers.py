"""
Shared "never trust a client-supplied id" resolution helpers
(Development Rule 12), mirroring apps.expenses.resolvers exactly.
`resolve_business()` never takes a client-supplied id — same reasoning
as every other app's identical helper (a tenant has at most one
`BusinessProfile` today).
"""

from django.shortcuts import get_object_or_404

from apps.branches.models import Branch
from apps.businesses.models import BusinessProfile
from apps.customers.models import Customer
from apps.suppliers.models import Supplier
from apps.warehouses.models import Warehouse

from .models import Account, AccountingPeriod, FiscalYear, JournalEntry


def resolve_business(tenant):
    return get_object_or_404(BusinessProfile, tenant=tenant)


def resolve_account(tenant, account_id):
    if not account_id:
        return None
    return get_object_or_404(Account.objects.for_tenant(tenant), public_id=account_id)


def resolve_fiscal_year(tenant, fiscal_year_id):
    return get_object_or_404(FiscalYear.objects.for_tenant(tenant), public_id=fiscal_year_id)


def resolve_period(tenant, period_id):
    return get_object_or_404(AccountingPeriod.objects.filter(fiscal_year__business__tenant=tenant), pk=period_id)


def resolve_journal_entry(tenant, journal_id):
    return get_object_or_404(JournalEntry.objects.for_tenant(tenant), public_id=journal_id)


def resolve_customer(tenant, customer_id):
    if not customer_id:
        return None
    return get_object_or_404(Customer.objects.for_tenant(tenant), public_id=customer_id)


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

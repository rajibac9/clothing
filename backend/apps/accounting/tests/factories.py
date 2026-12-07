from datetime import date

from apps.customers.tests.factories import make_customer  # noqa: F401
from apps.expenses.tests.factories import make_category as make_expense_category  # noqa: F401
from apps.expenses.tests.factories import make_payee as make_expense_payee  # noqa: F401
from apps.payments.tests.factories import system_cash_method  # noqa: F401
from apps.roles.tests.factories import add_member, make_superuser, make_user  # noqa: F401
from apps.suppliers.tests.factories import make_supplier  # noqa: F401
from apps.warehouses.tests.factories import make_business, make_tenant_with_owner_and_business, make_warehouse  # noqa: F401

from apps.accounting.models import AccountType
from apps.accounting.services import create_account, create_fiscal_year, set_account_mapping


def make_tenant_with_business():
    tenant, owner, business = make_tenant_with_owner_and_business()
    return tenant, owner, business


def make_account(business, code, name="Test Account", account_type=AccountType.ASSET, **fields):
    return create_account(business=business, code=code, name=name, account_type=account_type, **fields)


def make_fiscal_year(tenant, business, start_date=date(2026, 1, 1), end_date=date(2026, 12, 31), **fields):
    return create_fiscal_year(tenant=tenant, business=business, name="FY2026", start_date=start_date, end_date=end_date, **fields)


def make_standard_chart_of_accounts(business):
    """A minimal, representative Chart of Accounts covering every
    AccountType — enough for every report test to exercise real data."""
    accounts = {}
    accounts["assets"] = make_account(business, "1000", "Assets", AccountType.ASSET, allow_posting=False)
    accounts["cash"] = make_account(business, "1110", "Cash", AccountType.ASSET, parent=accounts["assets"])
    accounts["bank"] = make_account(business, "1120", "Bank", AccountType.ASSET, parent=accounts["assets"])
    accounts["ar"] = make_account(business, "1130", "Accounts Receivable", AccountType.ASSET, parent=accounts["assets"])
    accounts["inventory"] = make_account(business, "1200", "Inventory", AccountType.ASSET, parent=accounts["assets"])
    accounts["liabilities"] = make_account(business, "2000", "Liabilities", AccountType.LIABILITY, allow_posting=False)
    accounts["ap"] = make_account(business, "2110", "Accounts Payable", AccountType.LIABILITY, parent=accounts["liabilities"])
    accounts["equity"] = make_account(business, "3000", "Owner Equity", AccountType.EQUITY)
    accounts["revenue"] = make_account(business, "4000", "Sales Revenue", AccountType.REVENUE)
    accounts["sales_returns"] = make_account(business, "4100", "Sales Returns", AccountType.REVENUE)
    accounts["cogs"] = make_account(business, "5000", "Cost of Goods Sold", AccountType.EXPENSE)
    accounts["expense_default"] = make_account(business, "6000", "Operating Expenses", AccountType.EXPENSE)
    return accounts


def make_standard_mappings(tenant, accounts):
    from apps.accounting.models import AccountMappingType

    set_account_mapping(tenant=tenant, mapping_type=AccountMappingType.CASH, account=accounts["cash"])
    set_account_mapping(tenant=tenant, mapping_type=AccountMappingType.BANK, account=accounts["bank"])
    set_account_mapping(tenant=tenant, mapping_type=AccountMappingType.ACCOUNTS_RECEIVABLE, account=accounts["ar"])
    set_account_mapping(tenant=tenant, mapping_type=AccountMappingType.ACCOUNTS_PAYABLE, account=accounts["ap"])
    set_account_mapping(tenant=tenant, mapping_type=AccountMappingType.INVENTORY, account=accounts["inventory"])
    set_account_mapping(tenant=tenant, mapping_type=AccountMappingType.SALES_REVENUE, account=accounts["revenue"])
    set_account_mapping(tenant=tenant, mapping_type=AccountMappingType.SALES_RETURNS, account=accounts["sales_returns"])
    set_account_mapping(tenant=tenant, mapping_type=AccountMappingType.COGS, account=accounts["cogs"])
    set_account_mapping(tenant=tenant, mapping_type=AccountMappingType.EXPENSE_DEFAULT, account=accounts["expense_default"])


def make_full_accounting_setup():
    """Tenant + business + fiscal year (with auto-generated periods) +
    a standard Chart of Accounts + every mapping wired up — the common
    starting point almost every accounting test needs."""
    tenant, owner, business = make_tenant_with_business()
    fiscal_year = make_fiscal_year(tenant, business, is_current=True)
    accounts = make_standard_chart_of_accounts(business)
    make_standard_mappings(tenant, accounts)
    return tenant, owner, business, fiscal_year, accounts

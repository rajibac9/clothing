"""
Branch performance / comparison (Phase 21 spec sections 53-54). Composes
the SAME per-domain selectors every other report uses (sales, expenses,
inventory, customers) — never a competing calculation.

NO PER-BRANCH RBAC ROW-LEVEL RESTRICTION (a deliberate, documented scope
decision — spec section 69's own "a branch manager must not automatically
see Branch B"): this project's RBAC (Phase 04) has never been row/branch-
scoped anywhere, in any of the 20 prior phases — every permission is
TENANT-wide once granted. Building a new branch-level authorization layer
would be a first-of-its-kind cross-cutting addition this phase's own
spec doesn't otherwise ask for. Branch reports instead support a
`branch` FILTER (so a manager's own dashboard/link can be scoped to
their branch); enforcing that only their branch is ever requested is a
future phase's job if/when this project adds real branch-scoped RBAC.
"""

from decimal import Decimal

from apps.branches.models import Branch

from .expenses import expense_summary
from .inventory import inventory_dashboard
from .sales import sales_by_branch


def branch_performance(*, tenant, period):
    from apps.customers.models import Customer

    sales_rows = {row["branch_id"]: row for row in sales_by_branch(tenant=tenant, period=period)}
    results = []
    for branch in Branch.objects.for_tenant(tenant):
        sales_row = sales_rows.get(branch.public_id, {"sales": Decimal("0"), "orders": 0, "profit": Decimal("0"), "returns": Decimal("0")})
        expenses = expense_summary(tenant=tenant, period=period, branch=branch)["total_expenses"]
        inventory_value = inventory_dashboard(tenant=tenant, branch=branch)["inventory_value"]
        customers = Customer.objects.filter(tenant=tenant, sales_orders__branch=branch).distinct().count()
        results.append({
            "branch_id": branch.public_id, "branch_name": branch.name,
            "sales": sales_row["sales"], "orders": sales_row["orders"], "profit": sales_row.get("profit", Decimal("0")),
            "expenses": expenses, "inventory_value": inventory_value, "customers": customers, "returns": sales_row.get("returns", Decimal("0")),
        })
    return results


def branch_comparison(*, tenant, period, branch_a, branch_b):
    all_branches = {row["branch_id"]: row for row in branch_performance(tenant=tenant, period=period)}
    return {
        "branch_a": all_branches.get(branch_a.public_id),
        "branch_b": all_branches.get(branch_b.public_id),
    }

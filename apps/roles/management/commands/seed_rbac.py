"""
Idempotent RBAC bootstrap: the permission catalog + the 8 core system
roles + their default permission grants.

Deliberately a management command rather than a data migration (Phase 04
spec section 45): the catalog below will keep growing as later phases
add real modules, and a management command can be re-run any time
(`python manage.py seed_rbac`) to add newly-introduced permissions/roles
without a new migration for every catalog change. It's still schema-free
— it only ever inserts/updates rows, so running it in CI or a deploy
step alongside `migrate` is safe. Running it twice produces the same
end state (get_or_create / set() throughout, never bare create()).
"""

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.roles.models import Permission, PermissionAction, Role

# ---------------------------------------------------------------------------
# Permission catalog
#
# One tuple per resource: (module, resource, [actions]). Deliberately
# NOT exhaustive for every conceivable action — only what a described
# role capability (Phase 04 spec sections 4-11) or a near-term future
# module plausibly needs (spec section 46). New modules append here;
# existing codes are never renamed (spec section 47 — they're stable
# once used).
# ---------------------------------------------------------------------------
A = PermissionAction

CATALOG = [
    # module,       resource,        actions
    ("platform", "tenant", [A.MANAGE]),  # covers tenant lifecycle admin, including suspension
    ("platform", "config", [A.MANAGE]),
    ("tenants", "tenant", [A.VIEW, A.UPDATE]),
    ("tenants", "membership", [A.VIEW]),
    ("roles", "role", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),
    ("roles", "assignment", [A.MANAGE]),
    ("business", "business", [A.VIEW, A.CREATE, A.UPDATE]),  # Phase 05
    ("branches", "branch", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),
    ("warehouses", "warehouse", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),
    ("products", "product", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.ARCHIVE, A.ACTIVATE, A.EXPORT, A.IMPORT]),
    # Separate resource, not a bare boolean on the "product" permission,
    # specifically so it can be granted/withheld independently of general
    # product view access (Phase 06 spec sections 28, 52 — Cashiers see
    # products but never cost price by default).
    ("products", "product_cost", [A.VIEW]),
    ("products", "category", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),
    ("products", "brand", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),
    ("products", "unit", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),
    ("products", "attribute", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),
    ("products", "media", [A.MANAGE]),
    ("products", "variant", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.ARCHIVE, A.ACTIVATE]),  # Phase 07
    ("products", "attribute_option", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),  # Phase 07
    ("products", "variant_media", [A.MANAGE]),  # Phase 07
    # Phase 04 seeded VIEW/ADJUST/TRANSFER/RECEIVE as placeholders before
    # any inventory module existed. Phase 08 keeps all four (a permission
    # code, once seeded, is never removed — Development Rule 18) and
    # adds OPEN/RESERVE/RELEASE/EXPORT. `inventory.stock.transfer` is now
    # superseded by the finer-grained `inventory.transfer.*` group below
    # and is no longer checked by any view — kept only so the already-
    # seeded code isn't silently deleted from the catalog.
    ("inventory", "stock", [A.VIEW, A.OPEN, A.RECEIVE, A.ADJUST, A.TRANSFER, A.RESERVE, A.RELEASE, A.EXPORT]),
    # Phase 08 spec section 29 lists these as 4-segment names
    # ("inventory.stock.transfer.approve", "inventory.stock.count.view",
    # "inventory.stock.settings.manage") that don't fit this project's
    # strict <module>.<resource>.<action> convention (Permission.code is
    # always exactly 3 segments). Reshaped into their own resources
    # instead — same capabilities, project-consistent naming.
    ("inventory", "transfer", [A.VIEW, A.CREATE, A.APPROVE, A.COMPLETE, A.CANCEL]),  # Phase 08
    ("inventory", "count", [A.VIEW, A.CREATE, A.FINALIZE]),  # Phase 08
    ("inventory", "settings", [A.MANAGE]),  # Phase 08
    # Phase 04 seeded VIEW/CREATE/UPDATE/DELETE as a placeholder before
    # any supplier module existed. Phase 09 keeps all four and adds
    # ARCHIVE/ACTIVATE/EXPORT (Development Rule 18 — never remove a
    # seeded code). `product_cost` mirrors `products.product_cost`
    # exactly, but scoped to supplier-quoted cost (SupplierProduct.unit_cost)
    # rather than the product's own price. `product` here means "this
    # supplier's relationship to a product/variant" (SupplierProduct) —
    # a different module (`suppliers` vs `products`) from
    # `products.product.*`, so the shared resource name "product" never
    # collides.
    ("suppliers", "supplier", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.ARCHIVE, A.ACTIVATE, A.EXPORT]),
    ("suppliers", "product_cost", [A.VIEW]),  # Phase 09
    ("suppliers", "contact", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),  # Phase 09
    ("suppliers", "address", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),  # Phase 09
    ("suppliers", "product", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.PREFERRED]),  # Phase 09
    # Phase 04 seeded VIEW/CREATE/UPDATE/APPROVE/CANCEL as placeholders
    # before any purchasing module existed. Phase 10 keeps all five
    # (Development Rule 18) and adds DELETE/SUBMIT/SEND/CLOSE/EXPORT.
    # `suppliers.export`-style spec naming (`purchasing.export`, 2
    # segments) maps to `purchasing.purchase_order.export` instead —
    # the same reshaping precedent from Phase 06/08/09.
    ("purchasing", "purchase_order", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.SUBMIT, A.APPROVE, A.SEND, A.CANCEL, A.CLOSE, A.EXPORT]),
    # Mirrors products.product_cost / suppliers.product_cost exactly
    # (spec section 52) — gates unit_cost/discount/tax/shipping/
    # other_charges/subtotal/total_amount specifically, independent of
    # general PO visibility (e.g. a receiving clerk can see WHAT is on a
    # PO without seeing what it cost).
    ("purchasing", "purchase_order_cost", [A.VIEW]),  # Phase 10
    ("purchasing", "receipt", [A.VIEW, A.CREATE, A.UPDATE, A.POST, A.CANCEL]),  # Phase 10
    # Phase 04 seeded VIEW/CREATE/UPDATE/DELETE as placeholders before any
    # customer module existed. Phase 11 keeps all four and adds
    # ARCHIVE/ACTIVATE/SUSPEND/EXPORT (Development Rule 18).
    ("customers", "customer", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.ARCHIVE, A.ACTIVATE, A.SUSPEND, A.EXPORT]),
    ("customers", "group", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),  # Phase 11
    ("customers", "address", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),  # Phase 11
    # "notes" gates a single sensitive-PII FIELD BUNDLE (notes itself,
    # plus date_of_birth/tax_number/registration_number — see
    # CustomerSerializer's own docstring), not an independently
    # addressable resource — so only VIEW (visibility) and UPDATE (may
    # this PATCH change it) have a real enforcement point. The spec's
    # own suggested `customers.notes.create`/`.delete` are omitted
    # rather than seeded as permissions that would gate nothing real.
    ("customers", "notes", [A.VIEW, A.UPDATE]),  # Phase 11
    # Phase 04 seeded VIEW/CREATE/UPDATE/CANCEL as placeholders before
    # any sales module existed. Phase 12 keeps all four and adds
    # DELETE/CONFIRM/FULFILL/CLOSE/OVERRIDE_PRICE/EXPORT (Development
    # Rule 18).
    ("sales", "order", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.CONFIRM, A.CANCEL, A.FULFILL, A.CLOSE, A.OVERRIDE_PRICE, A.EXPORT]),
    # Mirrors purchasing.purchase_order_cost exactly (spec section 46) —
    # gates unit_price/discount/tax/shipping/other_charges/subtotal/
    # total_amount specifically, independent of general order visibility.
    ("sales", "order_cost", [A.VIEW]),  # Phase 12
    ("sales", "fulfillment", [A.VIEW, A.CREATE, A.UPDATE, A.POST, A.CANCEL]),  # Phase 12
    ("sales", "discount", [A.APPROVE]),
    ("pos", "sale", [A.VIEW, A.CREATE, A.VOID]),
    # Phase 04 seeded OPEN/CLOSE on "register" as placeholders before any
    # POS module existed — with hindsight (now that Phase 13 actually
    # builds session lifecycle) they almost certainly meant "open/close
    # a SESSION" (a shift), not CRUD on the physical register hardware.
    # Kept, never removed (Development Rule 18), but no longer granted
    # for anything new; the correctly-scoped `inventory.stock`-style
    # split is below: "register" now means physical-device CRUD,
    # "session" means shift lifecycle.
    ("pos", "register", [A.OPEN, A.CLOSE, A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.ACTIVATE, A.DEACTIVATE]),  # Phase 13
    ("pos", "session", [A.VIEW, A.OPEN, A.CLOSE]),  # Phase 13
    ("pos", "cart", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.HOLD, A.RESUME, A.CANCEL]),  # Phase 13
    ("pos", "cash", [A.VIEW, A.IN, A.OUT]),  # Phase 13
    # `pos.discount.apply` is new; `sales.order.override_price` (Phase
    # 12) is reused verbatim for POS price overrides per spec section
    # 20's own explicit instruction — no separate `pos.override_price`.
    ("pos", "discount", [A.APPLY]),  # Phase 13
    # Phase 15: extended, never renamed (Development Rule 18) — the
    # Phase 04 placeholder only ever had VIEW/CREATE/APPROVE.
    ("returns", "return", [A.VIEW, A.CREATE, A.SUBMIT, A.APPROVE, A.REJECT, A.RECEIVE, A.COMPLETE, A.CANCEL]),
    ("returns", "reason", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),  # ReturnReason lookup config
    # Phase 14: `payments.payment` (the Phase 04 placeholder) is extended,
    # never renamed (Development Rule 18) — REFUND is kept on the aggregate
    # even though refunds are actually recorded via `payments.refund`
    # below, since a `Payment`'s own status can transition to REFUNDED.
    ("payments", "payment", [A.VIEW, A.CREATE, A.PROCESS, A.CANCEL, A.REFUND]),
    ("payments", "transaction", [A.VIEW, A.CREATE]),  # the PaymentTransaction ledger
    ("payments", "method", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),  # tenant-custom PaymentMethod config
    ("payments", "provider", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),  # PaymentProvider config
    ("payments", "refund", [A.VIEW, A.CREATE, A.APPROVE, A.PROCESS]),  # refund-flavored PaymentTransaction workflow
    # Phase 16: extended, never renamed (Development Rule 18) — the
    # Phase 04 placeholder only ever had VIEW/CREATE/UPDATE/DELETE.
    # `.approve_own` is a SEPARATE, narrower grant from `.approve` —
    # spec section 24's self-approval policy (see README).
    ("expenses", "expense", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.SUBMIT, A.APPROVE, A.APPROVE_OWN, A.REJECT, A.PAY, A.CANCEL, A.EXPORT]),
    ("expenses", "category", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),
    ("expenses", "payee", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),
    ("expenses", "attachment", [A.VIEW, A.UPLOAD, A.DELETE]),
    ("expenses", "recurring", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.GENERATE]),
    ("accounting", "record", [A.VIEW, A.MANAGE, A.RECONCILE]),
    ("accounting", "invoice", [A.VIEW, A.MANAGE, A.PRINT]),
    # Phase 17 — new resources alongside the Phase 04 placeholders above
    # (kept untouched, never renamed, Development Rule 18).
    ("accounting", "account", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.ACTIVATE]),
    ("accounting", "fiscal_year", [A.VIEW, A.CREATE, A.UPDATE, A.CLOSE]),
    ("accounting", "period", [A.VIEW, A.OPEN, A.CLOSE]),  # periods are auto-generated with their fiscal year — no .create
    ("accounting", "journal", [A.VIEW, A.CREATE, A.UPDATE, A.POST, A.REVERSE]),
    ("accounting", "mapping", [A.VIEW, A.CREATE, A.UPDATE]),
    ("accounting", "opening_balance", [A.VIEW, A.CREATE, A.APPROVE]),
    ("accounting", "report", [A.TRIAL_BALANCE, A.GENERAL_LEDGER, A.PROFIT_LOSS, A.BALANCE_SHEET]),
    # Phase 18: extended, never renamed (Development Rule 18) — the
    # Phase 04 placeholder only ever had VIEW/CREATE/UPDATE/DELETE.
    ("employees", "employee", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.ACTIVATE, A.SUSPEND, A.TERMINATE, A.RESIGN, A.RETIRE, A.EXPORT]),
    ("employees", "department", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),
    ("employees", "position", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),
    ("employees", "address", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),
    ("employees", "emergency_contact", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),
    ("employees", "document", [A.VIEW, A.UPLOAD, A.DELETE]),
    ("employees", "compensation", [A.VIEW, A.CREATE, A.UPDATE]),
    # Phase 19: extended, never renamed (Development Rule 18) — the
    # Phase 04 placeholder only ever had VIEW/CREATE/UPDATE/DELETE.
    # `.override` is a separately-grantable bypass of a promotion's own
    # soft eligibility conditions (spec sections 55-56), never bundled
    # into ordinary promotion-management authority.
    ("promotions", "promotion", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.ACTIVATE, A.PAUSE, A.ARCHIVE, A.OVERRIDE, A.EXPORT]),
    ("promotions", "coupon", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE, A.ACTIVATE, A.DEACTIVATE]),
    ("promotions", "usage", [A.VIEW, A.EXPORT]),
    # Phase 20: extended, never renamed (Development Rule 18) — the
    # Phase 04 placeholder only ever had VIEW/MANAGE. `.adjust`/`.redeem`/
    # `.override` are separately-grantable, sensitive account-level
    # actions (spec sections 56-57) — never bundled into ordinary
    # program/account administration.
    ("loyalty", "program", [A.VIEW, A.MANAGE, A.CREATE, A.UPDATE, A.DELETE, A.ACTIVATE, A.DEACTIVATE]),
    ("loyalty", "tier", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),
    ("loyalty", "account", [A.VIEW, A.CREATE, A.UPDATE, A.SUSPEND, A.ACTIVATE, A.CLOSE, A.ADJUST, A.REDEEM, A.OVERRIDE, A.EXPORT]),
    ("loyalty", "transaction", [A.VIEW, A.EXPORT]),
    # Phase 21: extended, never renamed (Development Rule 18) — the
    # Phase 04 placeholders only ever had these three, VIEW/EXPORT only.
    # `reports.advanced` gates the PROFIT-sensitive slice of the
    # dashboard (gross profit, margin, receivables/payables) — a Cashier
    # gets the ordinary dashboard but never this (spec section 68),
    # mirroring `products.product_cost.view`'s own precedent. The spec's
    # own flat `reports.export` is reshaped into a per-resource `.export`
    # action on each resource below, the same reshaping this project has
    # applied to every other 2-segment spec-suggested code.
    ("reports", "dashboard", [A.VIEW]),
    ("reports", "sales", [A.VIEW, A.EXPORT]),
    ("reports", "inventory", [A.VIEW, A.EXPORT]),
    ("reports", "purchases", [A.VIEW, A.EXPORT]),
    ("reports", "customers", [A.VIEW, A.EXPORT]),
    ("reports", "suppliers", [A.VIEW, A.EXPORT]),
    ("reports", "expenses", [A.VIEW, A.EXPORT]),
    ("reports", "financial", [A.VIEW, A.EXPORT]),  # kept separate from other reports — sensitive (spec section 52)
    ("reports", "payments", [A.VIEW, A.EXPORT]),
    ("reports", "returns", [A.VIEW, A.EXPORT]),
    ("reports", "employees", [A.VIEW, A.EXPORT]),
    ("reports", "promotions", [A.VIEW, A.EXPORT]),
    ("reports", "loyalty", [A.VIEW, A.EXPORT]),
    ("reports", "branches", [A.VIEW, A.EXPORT]),
    ("reports", "advanced", [A.VIEW]),
    # Phase 04 seeded VIEW/MANAGE as placeholders before any notification module
    # existed. Phase 22 keeps both (Development Rule 18 — never remove a seeded
    # code) and adds `rule` as its own resource for AlertRule CRUD: `.view` here
    # is reserved for a future tenant-wide "all notifications" admin view (never
    # built this phase — an individual's own mailbox needs no permission at all,
    # see apps/notifications/views/notifications.py's own module docstring);
    # `.manage` is the audience for CRITICAL alert types (security/accounting
    # integrity/system) — see apps/notifications/constants.py's DEFAULT_ALERT_RULES.
    ("notifications", "notification", [A.VIEW, A.MANAGE]),
    ("notifications", "rule", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),  # Phase 22
    # Phase 23 — one resource covers the whole apps.documents module (File
    # is an internal building block, never its own permission — see
    # apps/documents/DOCUMENT_ARCHITECTURE.md). `.upload`/`.delete` also
    # gate the generic Attachment API (registry.py) for entities with no
    # attachment mechanism of their own; Product images (`products.media`),
    # Expense receipts (`expenses.attachment`), and Employee documents
    # (`employees.document`) keep using THEIR OWN already-seeded
    # permissions for the same actions on their own upload paths — never
    # duplicated here (Development Rule 101/102).
    ("documents", "document", [A.VIEW, A.UPLOAD, A.DOWNLOAD, A.UPDATE, A.DELETE, A.GENERATE, A.MANAGE]),
    ("integrations", "integration", [A.VIEW, A.MANAGE]),
    # Phase 04 seeded VIEW/UPDATE as placeholders before any settings module
    # existed. Phase 24 keeps both (Development Rule 18) and adds `.manage`
    # for the handful of settings spec section 70 explicitly flags as
    # needing extra protection (base currency, tax enablement, numbering
    # prefixes) — a stricter action than plain `.update`, not a second
    # resource. `store`/`store_credential` are new resources: connected
    # e-commerce websites and their API keys are meaningfully more
    # sensitive than an ordinary settings field (spec section 57).
    ("settings", "setting", [A.VIEW, A.UPDATE, A.MANAGE]),
    ("settings", "store", [A.VIEW, A.CREATE, A.UPDATE, A.DELETE]),  # Phase 24
    ("settings", "store_credential", [A.VIEW, A.CREATE, A.MANAGE]),  # Phase 24 — .manage covers revoke/rotate
]


def _all_codes(*resources):
    """resources: iterable of (module, resource) pairs -> every seeded
    permission code for those resources, regardless of action."""
    wanted = set(resources)
    return [
        f"{m}.{r}.{a.value if hasattr(a, 'value') else a}"
        for m, r, actions in CATALOG
        if (m, r) in wanted
        for a in actions
    ]


def _codes_for_modules(*modules):
    wanted = set(modules)
    return [
        f"{m}.{r}.{a.value if hasattr(a, 'value') else a}"
        for m, r, actions in CATALOG
        if m in wanted
        for a in actions
    ]


NON_PLATFORM_MODULES = [m for m, _r, _a in CATALOG if m != "platform"]

# ---------------------------------------------------------------------------
# System roles: (code, name, description, permission codes)
# ---------------------------------------------------------------------------
SYSTEM_ROLES = [
    (
        "SUPER_ADMIN",
        "Super Admin",
        "Manages the ERPFORNEPAL platform itself. In practice, platform authority "
        "is granted via User.is_superuser, not by holding this role — see "
        "apps/roles/models.py's SUPER_ADMIN_ROLE_CODE docstring. This role exists "
        "for catalog completeness and is deliberately unassignable through any "
        "tenant-scoped API.",
        _codes_for_modules(*[m for m, _r, _a in CATALOG]),  # everything, including platform.*
    ),
    (
        "STORE_OWNER",
        "Store Owner",
        "Full authority over one business — everything except platform-level administration.",
        _codes_for_modules(*NON_PLATFORM_MODULES),
    ),
    (
        "STORE_MANAGER",
        "Store Manager",
        "Day-to-day operations: products, inventory, sales, customers. Can VIEW the business's "
        "structure (business profile, branches, warehouses) but not restructure it — that's an "
        "Owner-level decision (Phase 05 spec section 28).",
        [
            "business.business.view",
            "branches.branch.view",
            "warehouses.warehouse.view",
            "products.product_cost.view",  # a manager needs margin visibility
            "suppliers.product_cost.view",  # Phase 09 — and supplier-quoted cost visibility too
            "purchasing.purchase_order_cost.view",  # Phase 10 — and PO commercial totals too
            "sales.order_cost.view",  # Phase 12 — and sales order commercial totals too
            "products.unit.view",
            *_all_codes(
                ("products", "product"),
                ("products", "category"),
                ("products", "brand"),
                ("products", "attribute"),
                ("products", "media"),
                ("products", "variant"),
                ("products", "attribute_option"),
                ("products", "variant_media"),
                ("inventory", "stock"),
                ("inventory", "transfer"),  # Phase 08 — day-to-day operations, not structural config
                ("inventory", "count"),  # Phase 08
                ("suppliers", "supplier"),
                ("suppliers", "contact"),  # Phase 09
                ("suppliers", "address"),  # Phase 09
                ("suppliers", "product"),  # Phase 09 — the vendor relationship IS day-to-day operations
                ("purchasing", "purchase_order"),  # Phase 10 — ordering stock IS day-to-day operations
                ("purchasing", "receipt"),  # Phase 10
                ("customers", "customer"),  # Phase 11
                ("customers", "group"),  # Phase 11
                ("customers", "address"),  # Phase 11
                ("customers", "notes"),  # Phase 11 — a manager needs the sensitive-PII bundle visible
                ("sales", "order"),  # includes override_price — a manager may authorize one
                ("sales", "fulfillment"),  # Phase 12
                ("sales", "discount"),
                ("pos", "sale"),
                ("pos", "register"),  # Phase 13 — managing the fleet of registers IS a manager-level task
                ("pos", "session"),  # Phase 13
                ("pos", "cart"),  # Phase 13
                ("pos", "cash"),  # Phase 13
                ("pos", "discount"),  # Phase 13
                ("returns", "return"),
                ("returns", "reason"),  # Phase 15
                ("payments", "payment"),  # Phase 14 — day-to-day payment handling
                ("payments", "transaction"),  # Phase 14
                ("payments", "refund"),  # Phase 14 — a manager may approve/process a refund
                ("reports", "sales"),
                ("reports", "inventory"),
            ),
            # Phase 16 — day-to-day business spending IS a manager-level task, mirroring the
            # existing payments.refund.approve precedent above. `.approve_own` is deliberately
            # withheld — self-approval stays an Accountant/Owner-level override (spec section 24).
            "expenses.expense.view",
            "expenses.expense.create",
            "expenses.expense.update",
            "expenses.expense.delete",
            "expenses.expense.submit",
            "expenses.expense.approve",
            "expenses.expense.reject",
            "expenses.expense.pay",
            "expenses.expense.cancel",
            "expenses.expense.export",
            *_all_codes(
                ("expenses", "category"),
                ("expenses", "payee"),
                ("expenses", "attachment"),
                ("expenses", "recurring"),
            ),
            # Phase 18 — day-to-day workforce administration IS a manager-level task, but
            # ending someone's employment (.terminate/.resign/.retire/.delete) and
            # compensation stay Owner-level (this project's established sensitive-action
            # separation, mirroring expenses.expense.approve_own and payments.refund.approve).
            "employees.employee.view",
            "employees.employee.create",
            "employees.employee.update",
            "employees.employee.activate",
            "employees.employee.suspend",
            *_all_codes(
                ("employees", "department"),
                ("employees", "position"),
                ("employees", "address"),
                ("employees", "emergency_contact"),
            ),
            # Phase 19 — day-to-day promotion administration IS a manager-level task, but
            # `.override` (bypassing a promotion's own eligibility conditions) stays an
            # Owner-level escalation, mirroring expenses.expense.approve_own /
            # payments.refund.approve's own established separation.
            "promotions.promotion.view",
            "promotions.promotion.create",
            "promotions.promotion.update",
            "promotions.promotion.delete",
            "promotions.promotion.activate",
            "promotions.promotion.pause",
            "promotions.promotion.archive",
            "promotions.promotion.export",
            *_all_codes(("promotions", "coupon")),
            "promotions.usage.view",
            # Phase 20 — day-to-day loyalty administration IS a manager-level task, but
            # `.adjust`/`.override` (bypassing balance/redemption safeguards) stay
            # Owner/Accountant-tier, mirroring `promotions.promotion.override`'s own separation.
            "loyalty.program.view",
            "loyalty.program.create",
            "loyalty.program.update",
            "loyalty.program.activate",
            "loyalty.program.deactivate",
            *_all_codes(("loyalty", "tier")),
            "loyalty.account.view",
            "loyalty.account.create",
            "loyalty.account.update",
            "loyalty.account.suspend",
            "loyalty.account.activate",
            "loyalty.account.close",
            "loyalty.account.redeem",
            "loyalty.transaction.view",
            # Phase 21 — broad operational reporting IS a manager-level task; a manager
            # already sees cost/margin data elsewhere in this catalog (product_cost,
            # order_cost, ...), so `.advanced` (profit/receivables/payables on the
            # dashboard) is included too. Full financial STATEMENTS and any `.export`
            # stay Owner/Accountant-tier, the same boundary Store Manager already
            # respects for `accounting.*` itself.
            "reports.dashboard.view",
            "reports.advanced.view",
            # reports.sales.*/reports.inventory.* (incl. .export) already granted via
            # the _all_codes(...) call above (a Phase 04-era grant, kept as-is).
            "reports.purchases.view", "reports.customers.view", "reports.suppliers.view",
            "reports.expenses.view", "reports.payments.view", "reports.returns.view",
            "reports.employees.view", "reports.promotions.view", "reports.loyalty.view",
            "reports.branches.view",
            # Phase 22 — configuring alert thresholds/audiences IS a manager-level
            # task (mirroring `reports.*`'s own operational-vs-sensitive split);
            # `.delete` stays Owner-tier, the same boundary applied throughout
            # this catalog for a destructive action on shared configuration.
            "notifications.rule.view",
            "notifications.rule.create",
            "notifications.rule.update",
            # Phase 23 — day-to-day document handling (uploading supplier/
            # customer files, generating invoices/receipts/credit notes) IS
            # a manager-level task; `.delete`/`.manage` stay Owner-tier, the
            # same boundary this catalog applies to every other destructive/
            # administrative action on shared records.
            "documents.document.view",
            "documents.document.upload",
            "documents.document.download",
            "documents.document.update",
            "documents.document.generate",
            # Phase 24 — day-to-day business configuration (Sales/Purchase/
            # POS/Documents/E-commerce settings, branch overrides) IS a
            # manager-level task; `.manage` (base currency, tax enablement,
            # numbering prefixes, store credentials) stays Owner-tier.
            "settings.setting.view",
            "settings.setting.update",
            "settings.store.view",
            "settings.store.create",
            "settings.store.update",
        ],
    ),
    (
        "INVENTORY_MANAGER",
        "Inventory Manager",
        "Stock and warehouse operations, and read-only product/catalog access for operational purposes "
        "(SKU, barcode, unit) — no product creation/editing authority and no financial permissions "
        "(Phase 06 spec section 45).",
        [
            "branches.branch.view",
            "products.product.view",
            "products.category.view",
            "products.brand.view",
            "products.variant.view",  # inventory is tracked at variant level (Phase 07 spec section 64)
            "suppliers.product_cost.view",  # Phase 09 — lead time/MOQ decisions need supplier cost visibility
            "purchasing.purchase_order_cost.view",  # Phase 10 — placing/receiving orders needs cost visibility
            "sales.order.view",  # Phase 12 — needs to see what's awaiting fulfillment, not administer orders
            "returns.return.view",  # Phase 15 — sees what's awaiting physical receipt
            "returns.return.receive",  # Phase 15 — receiving returned stock IS this role's core job, like purchasing.receipt
            *_all_codes(
                ("warehouses", "warehouse"),
                ("inventory", "stock"),
                ("inventory", "transfer"),  # Phase 08
                ("inventory", "count"),  # Phase 08
                ("inventory", "settings"),  # Phase 08 — this IS their job, unlike Store Manager
                ("products", "unit"),
                ("suppliers", "supplier"),
                ("suppliers", "contact"),  # Phase 09
                ("suppliers", "address"),  # Phase 09
                ("suppliers", "product"),  # Phase 09 — which supplier for which SKU is operational, not vendor admin
                ("purchasing", "purchase_order"),
                ("purchasing", "receipt"),  # Phase 10 — receiving IS this role's core job
                ("sales", "fulfillment"),  # Phase 12 — picking/packing/shipping IS this role's core job
                ("reports", "inventory"),
            ),
            # Phase 21 — this role's own operational reports.
            "reports.dashboard.view",
            "reports.purchases.view",
            "reports.suppliers.view",
            # Phase 22 — read visibility into how inventory/purchasing alert
            # rules (low stock, purchase approval, ...) are configured.
            "notifications.rule.view",
            # Phase 23 — receiving/attaching supplier invoices and generating
            # purchase order PDFs IS this role's own operational job.
            "documents.document.view",
            "documents.document.upload",
            "documents.document.download",
            "documents.document.generate",
        ],
    ),
    (
        "SALES_MANAGER",
        "Sales Manager",
        "Sales, orders, and customers — no accounting or system administration access.",
        [
            "customers.notes.view",  # Phase 11 — a sales manager needs the sensitive-PII bundle visible
            "sales.order_cost.view",  # Phase 12 — a manager needs commercial totals visibility
            "payments.payment.view",  # Phase 14 — visibility into whether an order was paid, no financial admin
            "payments.transaction.view",  # Phase 14
            "payments.refund.view",  # Phase 14
            "payments.refund.approve",  # Phase 14 — approving a customer-facing refund IS a sales decision
            *_all_codes(
                ("sales", "order"),
                ("sales", "fulfillment"),  # Phase 12
                ("sales", "discount"),
                ("customers", "customer"),
                ("customers", "group"),  # Phase 11
                ("customers", "address"),  # Phase 11
                ("pos", "sale"),
                ("pos", "register"),  # Phase 13
                ("pos", "session"),  # Phase 13
                ("pos", "cart"),  # Phase 13
                ("pos", "cash"),  # Phase 13
                ("pos", "discount"),  # Phase 13
                ("returns", "return"),  # Phase 15 — a sales manager runs the return workflow end to end
                ("reports", "sales"),
            ),
            # Phase 19 — running sales promotions IS a sales-manager-level task; `.override`
            # stays Owner-level (see Store Manager's own grant above for the same reasoning).
            "promotions.promotion.view",
            "promotions.promotion.create",
            "promotions.promotion.update",
            "promotions.promotion.activate",
            "promotions.promotion.pause",
            "promotions.promotion.archive",
            *_all_codes(("promotions", "coupon")),
            "promotions.usage.view",
            # Phase 20 — running customer loyalty IS a sales-manager-level task; `.adjust`/
            # `.override` stay Owner/Accountant-tier (see Store Manager's own grant above).
            "loyalty.program.view",
            "loyalty.tier.view",
            "loyalty.account.view",
            "loyalty.account.create",
            "loyalty.account.update",
            "loyalty.account.redeem",
            "loyalty.transaction.view",
            # Phase 21 — this role's own operational reports.
            "reports.dashboard.view",
            "reports.customers.view",
            "reports.returns.view",
            "reports.promotions.view",
            "reports.loyalty.view",
            # Phase 22 — read visibility into how sales/return/promotion alert
            # rules (large discount, high-value return, promotion ending, ...)
            # are configured.
            "notifications.rule.view",
            # Phase 23 — generating/downloading invoices, receipts, and
            # credit notes for a sale/return IS this role's own job;
            # uploading a customer document too. `.delete`/`.manage` stay
            # Owner-tier.
            "documents.document.view",
            "documents.document.upload",
            "documents.document.download",
            "documents.document.generate",
        ],
    ),
    (
        "CASHIER",
        "Cashier",
        "Focused POS access: sales, payments, permitted returns — nothing administrative or financial-reporting.",
        [
            "branches.branch.view",  # "view required branch information" — Phase 05 spec section 28
            "pos.sale.view",
            "pos.sale.create",
            "pos.register.view",  # sees their assigned register, does not manage the fleet of registers
            "products.product.view",
            "products.variant.view",  # a cashier sells a specific variant (e.g. Black/M), not just the base product
            "customers.customer.view",
            "customers.customer.create",
            "sales.order.view",  # Phase 12 — ringing up and confirming a sale, not administering orders
            "sales.order.create",
            "sales.order.confirm",
            "payments.payment.view",
            "payments.payment.create",
            "payments.payment.process",  # Phase 14 spec section 36 — process, but NOT refund.approve
            "returns.return.view",
            "returns.return.create",
            "returns.return.submit",  # Phase 15 — a cashier can request a return, never approve/receive/complete one
            "returns.reason.view",
            # Phase 19 — a cashier reads the promotion catalog (to know what's available/apply a
            # coupon during checkout) but never creates/edits/overrides one (spec section 56).
            "promotions.promotion.view",
            # Phase 20 — a cashier may look up and redeem a customer's points at checkout
            # (spec section 56's own explicit allowance), never adjust/override a balance.
            "loyalty.account.view",
            "loyalty.account.redeem",
            # Phase 21 — the ordinary (non-advanced — never profit/full-accounting, spec
            # section 68) dashboard only; no domain-specific report resource.
            "reports.dashboard.view",
            # Phase 23 — printing/reprinting the receipt for a sale they just
            # rang up IS this role's own job; never upload/update/delete/manage.
            "documents.document.view",
            "documents.document.download",
            "documents.document.generate",
            *_all_codes(
                ("pos", "session"),  # Phase 13 — opening/closing their own shift
                ("pos", "cart"),  # Phase 13 — day-to-day cart operations
                ("pos", "cash"),  # Phase 13 — managing their own drawer
                ("pos", "discount"),  # Phase 13 — routine discounts; sales.order.override_price stays manager-only
            ),
        ],
    ),
    (
        "ACCOUNTANT",
        "Accountant",
        "Financial records, expenses, and payments — no user/role/product/warehouse administration.",
        [
            "business.business.view",  # "business information needed for finance" — Phase 05 spec section 28
            "products.product.view",
            "products.variant.view",
            "products.product_cost.view",  # "cost information ... if permission allows" — Phase 06 spec section 45; reused for variant cost too (see README)
            "suppliers.supplier.view",  # Phase 09 — vendor visibility for financial records, no vendor administration
            "suppliers.product.view",
            "suppliers.product_cost.view",  # supplier-quoted cost is financially relevant
            "purchasing.purchase_order.view",  # Phase 10 — financial visibility into committed spend, no PO authority
            "purchasing.purchase_order_cost.view",  # Phase 10
            "sales.order.view",  # Phase 12 — financial visibility into revenue, no sales authority
            "sales.order_cost.view",  # Phase 12
            "returns.return.view",  # Phase 15 — financial visibility into refund exposure, no return-workflow authority
            "returns.reason.view",
            *_all_codes(
                ("payments", "payment"),
                ("payments", "transaction"),  # Phase 14 — the accountant reconciles the raw ledger
                ("payments", "method"),  # Phase 14 — configuring accepted tender types is a finance decision
                ("payments", "provider"),  # Phase 14
                ("payments", "refund"),  # Phase 14 — full refund authority, including approval
                ("expenses", "expense"),  # includes approve_own — the accountant is the senior financial role
                ("expenses", "category"),  # Phase 16
                ("expenses", "payee"),  # Phase 16
                ("expenses", "attachment"),  # Phase 16
                ("expenses", "recurring"),  # Phase 16
                ("accounting", "record"),
                ("accounting", "invoice"),
                ("accounting", "account"),  # Phase 17 — the accountant owns the Chart of Accounts
                ("accounting", "fiscal_year"),
                ("accounting", "period"),
                ("accounting", "journal"),
                ("accounting", "mapping"),
                ("accounting", "opening_balance"),
                ("accounting", "report"),
                ("reports", "financial"),
            ),
            # Phase 19 — financial visibility into discount/promotion exposure, no promotion authority.
            "promotions.usage.view",
            "promotions.usage.export",
            # Phase 20 — financial visibility into the points liability, no loyalty administration authority.
            "loyalty.account.view",
            "loyalty.transaction.view",
            "loyalty.transaction.export",
            # Phase 21 — the accountant is this project's senior financial reporting role.
            "reports.dashboard.view",
            "reports.advanced.view",
            "reports.expenses.view", "reports.expenses.export",
            "reports.payments.view", "reports.payments.export",
            "reports.purchases.view", "reports.suppliers.view",
            "reports.returns.view",
            # Phase 22 — the accountant is this project's audience for CRITICAL
            # alerts (accounting integrity foremost among them — see
            # apps/notifications/periodic_checks.py:check_accounting_integrity),
            # and needs read visibility into how financial alert rules are
            # configured; `.create`/`.update`/`.delete` stay Owner/Manager-tier.
            "notifications.notification.manage",
            "notifications.rule.view",
            # Phase 23 — the accountant is this project's senior financial-
            # document role: generating/managing invoices, receipts, credit
            # notes, and accounting/expense documents, including deleting a
            # mistaken upload — `.manage` (bulk/administrative document
            # operations) stays with the accountant here specifically
            # because financial-document integrity is this role's job,
            # mirroring its own `accounting.*`/`reports.financial` authority.
            "documents.document.view",
            "documents.document.upload",
            "documents.document.download",
            "documents.document.update",
            "documents.document.delete",
            "documents.document.generate",
            "documents.document.manage",
            # Phase 24 — the accountant configures Tax/Purchase/business
            # financial settings (view/update); base-currency and numbering-
            # prefix changes (`.manage`) stay Owner-tier — the same
            # "senior financial role, but not full platform administration"
            # boundary this catalog already applies to `accounting.*` itself.
            "settings.setting.view",
            "settings.setting.update",
        ],
    ),
    (
        "EMPLOYEE",
        "Employee",
        "Restricted, general-purpose baseline — least privilege by default.",
        ["products.product.view", "customers.customer.view"],
    ),
]


class Command(BaseCommand):
    help = "Seed the RBAC permission catalog and the 8 core system roles. Idempotent — safe to run repeatedly."

    @transaction.atomic
    def handle(self, *args, **options):
        created_permissions = 0
        for module, resource, actions in CATALOG:
            for action in actions:
                action_value = action.value if hasattr(action, "value") else action
                _perm, created = Permission.objects.update_or_create(
                    module=module,
                    resource=resource,
                    action=action_value,
                    defaults={"name": f"{action_value.title()} {resource.replace('_', ' ').title()}", "is_system": True},
                )
                created_permissions += int(created)

        created_roles = 0
        for code, name, description, permission_codes in SYSTEM_ROLES:
            role, created = Role.objects.update_or_create(
                tenant=None,
                code=code,
                defaults={"name": name, "description": description, "is_system": True, "is_active": True},
            )
            created_roles += int(created)
            permissions = Permission.objects.filter(code__in=permission_codes)
            missing = set(permission_codes) - set(permissions.values_list("code", flat=True))
            if missing:
                self.stderr.write(self.style.WARNING(f"{code}: unknown permission codes skipped: {sorted(missing)}"))
            role.permissions.set(permissions)

        self.stdout.write(
            self.style.SUCCESS(
                f"RBAC seed complete: {created_permissions} permission(s) created "
                f"(catalog has {Permission.objects.count()} total), "
                f"{created_roles} role(s) created ({Role.objects.filter(tenant=None).count()} system roles total)."
            )
        )

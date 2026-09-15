# ERPFORNEPAL

A multi-tenant General Retail ERP platform backend. This repository has
completed **Phase 01 (backend foundation)**, **Phase 02
(multi-tenancy)**, **Phase 03 (authentication)**, **Phase 04
(roles & permissions)**, **Phase 05 (business, branches &
warehouses)**, **Phase 06 (product catalog)**, **Phase 07 (product
variants & attribute values)**, **Phase 08 (inventory & stock
management)**, and **Phase 09 (suppliers & supplier management)** —
see [Development Rules](#development-rules) before adding anything
beyond what's already here.

## Project Overview

ERPFORNEPAL is designed to serve many kinds of retail businesses (general
retail, fashion, footwear, electronics, cosmetics, grocery, furniture,
jewelry, books/stationery, and others) on one shared, configurable core —
not one architecture per industry. Products, categories, attributes,
pricing, inventory, and reporting are all meant to be configuration on top
of a common data model, added in later phases.

Phase 01 delivered the backend skeleton every later phase builds on: a
Django + DRF project wired to PostgreSQL, environment-based settings,
versioned API structure, a health check, centralized logging and error
handling, CORS, a testing setup, and Docker support.

Phase 02 added the platform's multi-tenancy foundation: a shared
PostgreSQL database with strict, backend-enforced tenant isolation — see
[Multi-Tenancy](#multi-tenancy-phase-02) below.

Phase 03 added JWT-based authentication on a custom, email-only user
model: registration, email verification, login/logout, token refresh
with rotation and revocation, password reset/change, and integration
with Phase 02's tenant membership — see
[Authentication](#authentication-phase-03) below.

Phase 04 added role-based access control: a permission catalog, 8
predefined system roles plus tenant-defined custom roles, roles assigned
per tenant membership (never globally to a user), and a single
`has_permission(user, tenant, code)` decision point every future
protected endpoint will call — see [Roles & Permissions](#roles--permissions-phase-04)
below.

Phase 05 added the operational business structure every future module
(products, inventory, sales, POS, ...) will hang off of: a
`BusinessProfile` extending each Tenant with registration/tax/address
detail, `Branch` (physical locations), and `Warehouse` (inventory
locations — either attached to a branch or a business-wide central
warehouse) — see [Business Structure](#business-structure-phase-05)
below.

Phase 06 added the product catalog: one generic `Product` model shared
by every retail vertical (no `FashionProduct`/`ElectronicsProduct`/
`GroceryProduct`), hierarchical `Category` trees, `Brand`, a system +
tenant-custom `Unit` catalog, and an `AttributeDefinition` foundation so
Fashion's Color/Size and Electronics' RAM/Storage live as *data*, never
as schema — see [Product Catalog](#product-catalog-phase-06) below.
**No further business modules (inventory, suppliers, purchasing, sales,
POS, customers, etc.) exist yet** — Phase 06 builds what a product *is*,
not what happens to it (stock, orders, pricing rules).

Phase 07 added product variants: `ProductVariant` (Color+Size/Storage-
style sellable SKUs under one parent `Product`), `AttributeOption` (a
relational option table for variant-usable CHOICE attributes, alongside
Phase 06's existing free-text `choices` JSON), a deterministic
combination-uniqueness signature, price inheritance from parent to
variant, and per-variant media — see
[Product Variants](#product-variants-phase-07) below. **No inventory,
stock levels, or order-facing modules exist yet** — Phase 07 builds what
a *sellable unit* of a product is, not what happens to its stock.

Phase 08 added inventory and stock management: warehouse-level
`InventoryBalance` for every simple product and variant, an immutable
`StockMovement` ledger behind every physical stock change, opening
stock, generic receiving, adjustments, warehouse-to-warehouse
`StockTransfer`s, `StockReservation`s (a foundation for future Sales/
POS/E-commerce), and `StockCount` reconciliation — see
[Inventory & Stock Management](#inventory--stock-management-phase-08)
below. **No suppliers, purchasing, sales, POS, payments, customers, or
accounting exist yet** — Phase 08 builds what quantity of a sellable
item exists where, not what causes it to change (a purchase order, a
sale) or what it's worth (accounting valuation).

Phase 09 added supplier management: `Supplier` (a tenant-owned business
partner), `SupplierContact`/`SupplierAddress` (each with an atomic
primary-promotion pattern), and `SupplierProduct` — "Supplier X can
supply this Product/Variant under these commercial terms" (SKU, cost +
currency, MOQ, order multiple, lead time, and a SKU-specific preferred
supplier) — see
[Suppliers & Supplier Management](#suppliers--supplier-management-phase-09)
below. **No Purchase Orders, Goods Receipts, supplier invoices, or
Accounts Payable exist yet** — Phase 09 builds the vendor information a
future Purchasing phase will read from, not anything that spends money
or moves stock on its own.

## Technology Stack

| Concern              | Choice                                     |
|-----------------------|---------------------------------------------|
| Language              | Python 3.12                                |
| Web framework         | Django 5.2 (LTS)                           |
| API framework         | Django REST Framework 3.16                 |
| Auth                  | Custom email-only user model + JWT (djangorestframework-simplejwt) |
| Authorization         | Custom RBAC — Role/Permission models, per-tenant-membership assignment |
| Database              | PostgreSQL 16                              |
| Env/config            | django-environ                             |
| CORS                  | django-cors-headers                        |
| Dev server            | Django's runserver                         |
| Production server     | gunicorn + WhiteNoise (static files)       |
| Containerization      | Docker / Docker Compose                    |
| Future infrastructure | Redis, Celery (not wired up yet)           |
| Frontend (Phase 26, `frontend/`) | React 19, TypeScript, Vite 8, React Router 7, TanStack Query 5, Axios, React Hook Form + Zod, Tailwind CSS 4 |

## Requirements

- Python 3.12+
- PostgreSQL 14+ (16 recommended)
- pip / venv
- Docker & Docker Compose (optional, for containerized dev)

## Project Structure

```
ERPFORNEPAL/
├── manage.py
├── config/                    # Project-level configuration (not a business app)
│   ├── settings/
│   │   ├── base.py            # Shared settings
│   │   ├── development.py     # Local dev overrides
│   │   └── production.py      # Production-hardened overrides
│   ├── api/
│   │   ├── urls.py            # /api/ -> dispatches to versions
│   │   └── v1/
│   │       ├── urls.py        # /api/v1/ routes (health, auth/, tenants/)
│   │       └── views.py       # Health check
│   ├── urls.py                # Root URLConf (admin/ + api/)
│   ├── wsgi.py
│   └── asgi.py
├── apps/                      # Business/domain apps live here, one per directory
│   ├── accounts/                  # Authentication: custom User, JWT (Phase 03)
│   │   ├── models.py                # User (email-only), UserStatus, LoginEvent
│   │   ├── managers.py               # UserManager (create_user/create_superuser)
│   │   ├── tokens.py                 # signed, single-use email-verification / password-reset tokens
│   │   ├── cookies.py                # HttpOnly refresh-token cookie handling
│   │   ├── emails.py                 # AuthEmailService — verification/reset emails
│   │   ├── services.py               # AuthService — login/logout/refresh/verify/reset/change
│   │   ├── serializers.py, views.py, urls.py, admin.py
│   │   └── tests/                    # registration, login, tokens, logout, verification, reset, change, security
│   ├── tenants/                   # Multi-tenancy: Tenant, TenantMembership (Phase 02)
│   │   ├── models/                 # tenant.py, membership.py, base.py (TenantOwnedModel), choices.py
│   │   ├── context.py               # resolve_tenant_context() — the tenant-resolution mechanism
│   │   ├── permissions.py           # HasTenantContext, IsTenantOwnerOrSuperAdmin
│   │   ├── mixins.py                # TenantScopedQuerySetMixin (for future tenant-owned models)
│   │   ├── services.py              # TenantService — transactional tenant/membership creation
│   │   ├── serializers.py, views.py, urls.py, admin.py
│   │   └── tests/                    # models, services, context, API, cross-tenant security
│   ├── roles/                     # RBAC: Permission, Role, assignment (Phase 04)
│   │   ├── models.py                # Permission, Role, RolePermission, TenantMembershipRole
│   │   ├── engine.py                 # get_effective_permissions() / has_permission() — the decision point
│   │   ├── permissions.py            # HasRBACPermission("module.resource.action") DRF permission factory
│   │   ├── services.py               # RoleService — role CRUD + assignment, all the anti-escalation checks
│   │   ├── management/commands/seed_rbac.py  # idempotent permission catalog + system role seed
│   │   ├── serializers.py, views.py, urls.py, admin.py
│   │   └── tests/                    # models, engine, role API, assignment API, security scenarios
│   ├── businesses/                # BusinessProfile (1:1 with Tenant) + BusinessOwnedModel base (Phase 05)
│   │   ├── models.py                # BusinessProfile, BusinessType, BusinessOwnedModel/Manager/QuerySet
│   │   ├── services.py               # BusinessProfileService — create/update
│   │   ├── serializers.py, views.py (singleton /api/v1/business/), urls.py, admin.py
│   │   └── tests/                    # + shared factories reused by branches/warehouses tests
│   ├── branches/                  # Branch — physical locations (Phase 05)
│   │   ├── models.py                # Branch(BusinessOwnedModel) — case-insensitive code, single default
│   │   ├── services.py               # BranchService — atomic default-switching, safe deactivation
│   │   ├── serializers.py, views.py, urls.py, admin.py
│   │   └── tests/
│   ├── warehouses/                 # Warehouse — inventory locations, branch optional (Phase 05)
│   │   ├── models.py                # Warehouse(BusinessOwnedModel) — branch=None means central warehouse
│   │   ├── services.py               # WarehouseService — same pattern as BranchService + branch validation
│   │   ├── serializers.py, views.py, urls.py, admin.py
│   │   └── tests/
│   ├── products/                  # Product catalog + variants: Product, Category, Brand, Unit, Attributes (Phase 06), ProductVariant (Phase 07)
│   │   ├── models/                  # product.py, category.py, brand.py, unit.py, attribute.py (+ AttributeOption), variant.py, media.py, base.py (ProductOwnedModel), choices.py
│   │   ├── services/                 # ProductService, CategoryService, BrandService, UnitService, AttributeService, AttributeOptionService, ProductVariantService, identifiers.py (shared SKU/barcode uniqueness)
│   │   ├── serializers/, views/       # split into one module per resource — see each __init__.py
│   │   ├── management/commands/seed_units.py  # idempotent system-unit seed (PCS, KG, L, ...)
│   │   ├── urls.py, admin.py
│   │   └── tests/                    # product/category/brand/unit/attribute/media CRUD + variant/attribute-option CRUD, combinations, media, RBAC, cross-tenant security
│   ├── inventory/                 # Inventory & stock: balances, ledger, transfers, reservations, counts (Phase 08)
│   │   ├── models/                  # item.py (InventoryItem), balance.py, movement.py, transfer.py, reservation.py, count.py, settings.py, choices.py
│   │   ├── services/                 # stock.py (opening/receive/adjust), transfers.py, reservations.py, counts.py
│   │   ├── selectors.py               # low_stock_balances() — read-only query helpers
│   │   ├── validators.py              # re-exports common.validators.validate_quantity_precision (moved there in Phase 09)
│   │   ├── serializers/, views/       # split into one module per resource — see each __init__.py
│   │   ├── urls.py, admin.py
│   │   └── tests/                    # opening stock/receiving/adjustments/transfers/reservations/counts,
│   │                                  # precision, RBAC, cross-tenant security, concurrency
│   ├── suppliers/                 # Suppliers: contacts, addresses, supplier-product relationships (Phase 09)
│   │   ├── models/                  # supplier.py, contact.py, address.py, supplier_product.py, choices.py
│   │   ├── services/                 # suppliers.py, contacts.py, addresses.py, supplier_products.py
│   │   ├── serializers/, views/       # split into one module per resource — see each __init__.py; views/resolvers.py
│   │   ├── urls.py, admin.py
│   │   └── tests/                    # supplier CRUD/lifecycle, contacts, addresses, supplier-product
│   │                                  # relationships (simple + variant), RBAC, cost-visibility, tenant isolation
│   ├── purchasing/                # Purchase Orders + Goods Receipts (Phase 10)
│   │   ├── models/                  # purchase_order.py, purchase_order_line.py, goods_receipt.py,
│   │   │                            # goods_receipt_line.py, numbering.py (DocumentSequence), choices.py
│   │   ├── services/                 # numbering.py, calculations.py, purchase_orders.py,
│   │   │                            # purchase_order_lines.py, goods_receipts.py (the ONE place inventory changes)
│   │   ├── serializers/, views/       # split into one module per resource — see each __init__.py; views/resolvers.py
│   │   ├── urls.py, admin.py
│   │   └── tests/                    # PO creation/numbering/lifecycle, lines (MOQ/order-multiple/snapshots/
│   │                                  # totals), goods receipt (partial/full/over-receiving/idempotency),
│   │                                  # inventory integration, RBAC, cost-visibility, tenant isolation, concurrency
│   ├── customers/                 # Customers: groups, addresses, duplicate detection (Phase 11)
│   │   ├── models/                  # customer.py, group.py, address.py, choices.py
│   │   ├── services/                 # customers.py, groups.py, addresses.py, duplicate_detection.py
│   │   ├── validators.py              # normalize_phone(), validate_customer_name()
│   │   ├── serializers/, views/       # split into one module per resource — see each __init__.py; views/resolvers.py
│   │   ├── urls.py, admin.py
│   │   └── tests/                    # customer CRUD/validation/lifecycle, groups, addresses (primary-per-type),
│   │                                  # duplicate detection, RBAC, tenant isolation, privacy/sensitive-field gating
│   ├── sales/                     # Sales Orders + Fulfillments (Phase 12)
│       ├── models/                  # sales_order.py, sales_order_line.py, fulfillment.py, choices.py
│       ├── services/                 # numbering.py (reuses Phase 10's DocumentSequence), calculations.py,
│       │                            # pricing.py (wraps Phase 07's effective-price logic), sales_orders.py,
│       │                            # sales_order_lines.py, fulfillment.py (the ONE place inventory changes)
│       ├── serializers/, views/       # split into one module per resource — see each __init__.py; views/resolvers.py
│       ├── urls.py, admin.py
│       └── tests/                    # SO creation/numbering/lifecycle/snapshots, lines (pricing/override/totals),
│                                      # fulfillment (partial/full/over-fulfillment/idempotency), inventory + reservation
│                                      # integration, RBAC, cost-visibility, tenant isolation, concurrency
│   ├── pos/                       # Point of Sale: registers, sessions, carts, cash (Phase 13)
│   │   ├── models/                  # register.py, session.py, cart.py (POSCart + POSCartItem), cash_movement.py, choices.py
│   │   ├── services/                 # registers.py, sessions.py, cash.py, carts.py, product_lookup.py,
│   │   │                            # checkout.py (the ONE place a POS sale becomes a real SalesOrder,
│   │   │                            # and — Phase 14 — a real settled Payment)
│   │   ├── serializers/, views/       # split into one module per resource — see each __init__.py; views/resolvers.py
│   │   ├── urls.py, admin.py
│   │   └── tests/                    # register CRUD, session open/close + cash calculation, cash movements,
│   │                                  # product lookup (barcode/SKU/name), cart CRUD + hold/resume, full checkout
│   │                                  # flow (simple/variant/override/insufficient-stock/idempotency), RBAC,
│   │                                  # tenant isolation, concurrency, real-Payment checkout integration (Phase 14)
│   ├── payments/                  # Payments, PaymentTransactions (incl. refunds), PaymentMethods, Providers (Phase 14)
│   │   ├── models/                   # payment_method.py, provider.py, payment.py, transaction.py, choices.py
│   │   ├── providers/                # base.py (PaymentProviderAdapter interface), mock.py (the only implementation)
│   │   ├── services/                 # numbering.py, payment_methods.py, providers.py, payments.py,
│   │   │                            # transactions.py (the ONE place a PaymentTransaction is created/decided), refunds.py
│   │   ├── selectors.py              # read-only query helpers, incl. real cash-transaction queries for POS sessions
│   │   ├── resolvers.py, serializers/, views/  # views/webhook.py is the (deliberately-always-rejecting) webhook scaffold
│   │   ├── urls.py, admin.py
│   │   └── tests/                    # method/provider CRUD + system-immutability, payment create/process/cancel
│   │                                  # (incl. cash tendered/change, split tender, overpayment rejection), transaction
│   │                                  # immutability, refund create/process (incl. double-refund rejection), API,
│   │                                  # RBAC (incl. cashier-cannot-approve-refund), tenant isolation, concurrency
│   ├── returns/                   # SalesReturn + SalesReturnLine, ReturnReason (Phase 15) — Return != Refund
│   │   ├── models/                   # choices.py (ReturnStatus), reason.py, sales_return.py, sales_return_line.py
│   │   ├── services/                 # numbering.py, reasons.py, returns.py (the ONE place the lifecycle +
│   │   │                            # quantity-claiming + Phase 08/14 integration happen)
│   │   ├── resolvers.py, serializers/, views/, urls.py, admin.py
│   │   └── tests/                    # return/reason CRUD, full lifecycle (submit/approve/reject/receive/complete/
│   │                                  # cancel), quantity-claim + release, restockable vs non-restockable inventory
│   │                                  # integration (RETURN_IN movement), refund-via-Phase-14 integration, API,
│   │                                  # RBAC (incl. cashier-cannot-approve/receive), tenant isolation, concurrency
│   ├── expenses/                  # ExpenseCategory, Expense, ExpensePayee, ExpenseAttachment,
│   │   │                          # RecurringExpenseTemplate (Phase 16) — business spending, NOT accounting
│   │   ├── models/                   # category.py, payee.py, expense.py, attachment.py, recurring.py, choices.py
│   │   ├── services/                 # numbering.py, categories.py, payees.py, calculations.py, attachments.py,
│   │   │                            # recurring.py, expenses.py (the ONE place the lifecycle + self-approval
│   │   │                            # policy + business/branch/warehouse validation happen)
│   │   ├── management/commands/generate_recurring_expenses.py  # schedule-agnostic — see that file's own docstring
│   │   ├── resolvers.py, serializers/, views/, urls.py, admin.py
│   │   └── tests/                    # category (incl. circular-hierarchy prevention), payee, expense CRUD +
│   │                                  # Decimal calculation + business/branch/warehouse validation, full lifecycle
│   │                                  # (incl. reject-then-resubmit, self-approval policy), attachments (incl.
│   │                                  # file-type/size validation), recurring generation (incl. idempotent replay,
│   │                                  # month-end edge case), API, RBAC, tenant isolation, concurrency
│   ├── accounting/                # Account (Chart of Accounts), FiscalYear, AccountingPeriod, JournalEntry +
│   │   │                          # JournalEntryLine, AccountingAccountMapping (Phase 17) — double-entry bookkeeping
│   │   ├── models/                   # account.py, fiscal_year.py, period.py, journal.py, mapping.py, choices.py
│   │   ├── services/                 # numbering.py, accounts.py, fiscal_years.py (auto-generates periods),
│   │   │                            # periods.py, mappings.py, journal.py (create/add_line/post — the ONE place
│   │   │                            # double-entry validation happens), reversal.py, posting.py (the 6 automatic
│   │   │                            # posting integrations), reports.py (General Ledger/Trial Balance/P&L/Balance
│   │   │                            # Sheet — query services, no duplicate ledger table), ar_ap.py (same principle)
│   │   ├── signals.py                # wires the 6 automatic postings via post_save — Sales/Payments/Purchasing/
│   │   │                            # Expenses/Returns files are NEVER modified; this app only ever listens
│   │   ├── resolvers.py, serializers/, views/, urls.py, admin.py
│   │   └── tests/                    # account hierarchy (incl. circular prevention, demote-with-history
│   │                                  # rejection), fiscal year/period (incl. auto-generated periods, non-calendar
│   │                                  # years, overlap prevention, closing), journal CRUD + double-entry validation
│   │                                  # + posting + immutability + reversal, mappings, AR/AP balance queries,
│   │                                  # automatic posting for all 6 source types (incl. idempotency), reports
│   │                                  # (incl. the accounting-equation invariants), API, RBAC, tenant isolation,
│   │                                  # concurrency
│   ├── employees/                 # Employee, Department, JobPosition, EmployeeAddress, EmergencyContact,
│   │   │                          # EmployeeDocument, EmployeeCompensationProfile (Phase 18) — workforce HR
│   │   │                          # identity, strictly separate from User/RBAC Role/JobPosition-as-permission
│   │   ├── models/                   # employee.py, department.py, position.py, address.py, emergency_contact.py,
│   │   │                            # document.py, compensation.py, choices.py
│   │   ├── services/                 # numbering.py, employees.py (lifecycle + manager-cycle + branch/warehouse
│   │   │                            # validation), user_linking.py (the ONLY two places Employee.user changes),
│   │   │                            # departments.py, positions.py, addresses.py, emergency_contacts.py,
│   │   │                            # documents.py, compensation.py
│   │   ├── resolvers.py, serializers/, views/, urls.py, admin.py
│   │   └── tests/                    # department/position CRUD (incl. circular-hierarchy prevention), employee
│   │                                  # CRUD + business/branch/warehouse validation, full lifecycle (5 named
│   │                                  # services only), manager hierarchy (incl. self-manager and circular
│   │                                  # rejection), user linking (incl. unlink-never-deletes-User), addresses/
│   │                                  # emergency contacts (incl. one-active-primary), documents (incl. file
│   │                                  # validation), compensation (incl. effective-dated succession), API, RBAC,
│   │                                  # tenant isolation, concurrency
│   ├── promotions/                # Promotion, CouponCode, 7 typed target join tables, PromotionUsage (Phase 19)
│   │   │                          # — the ONE centralized, server-authoritative discount engine for POS/Sales/
│   │   │                          # a future e-commerce channel; never a per-channel discount reimplementation
│   │   ├── models/                   # promotion.py, targets.py (7 typed join tables), coupon.py, usage.py, choices.py
│   │   ├── services/                 # engine.py (evaluate_promotions() — the ONE discount-calculation function,
│   │   │                            # reused by preview/confirm alike), usage.py (confirm-time apply + record,
│   │   │                            # cancel-time reversal), preview.py, promotions.py (CRUD + lifecycle),
│   │   │                            # targets.py, coupons.py
│   │   ├── signals.py                # reacts to SalesOrder CONFIRMED/CANCELLED — never edits apps.sales/apps.pos
│   │   ├── resolvers.py, serializers/, views/, urls.py, admin.py
│   │   └── tests/                    # CRUD, lifecycle, targets, coupons, engine (percentage/fixed/targeting/
│   │                                  # customer/minimums/time-window/stacking/branch/channel/coupon), usage
│   │                                  # limits + concurrency, Sales/POS/Returns integration, API, RBAC, tenant
│   │                                  # isolation
│   ├── loyalty/                   # LoyaltyProgram, LoyaltyTier, LoyaltyAccount, LoyaltyPointTransaction (Phase 20)
│       │                          # — the ONE centralized points engine for POS/Sales/a future e-commerce channel;
│       │                          # the immutable ledger is the source of truth, the account balance a projection
│       ├── models/                   # program.py, tier.py, account.py, transaction.py (the immutable ledger), choices.py
│       ├── services/                 # ledger.py (_post_transaction() — the ONE place a ledger row is ever
│       │                            # created/a balance ever written), earning.py, redemption.py, adjustments.py,
│       │                            # returns.py (proportional reversal), expiration.py (FIFO lot allocation),
│       │                            # tiers.py, programs.py, accounts.py, numbering.py
│       ├── signals.py                # reacts to SalesOrder CONFIRMED + SalesReturn COMPLETED — never edits
│       │                            # apps.sales/apps.pos/apps.returns
│       ├── management/commands/      # expire_loyalty_points.py — schedule-agnostic, safe to run repeatedly
│       ├── resolvers.py, serializers/, views/, urls.py, admin.py
│       └── tests/                    # programs, tiers (incl. qualification calculation), accounts (incl.
│                                      # enrollment/lifecycle), earning (incl. tier multiplier/discount/tax
│   │                                  # exclusion/idempotency), redemption + manual adjustments + ledger
│   │                                  # immutability, returns integration (incl. partial/multiple-return capping),
│   │                                  # expiration (incl. FIFO allocation), concurrency, POS integration, API,
│   │                                  # RBAC, tenant isolation
│   ├── reports/                   # Phase 21 — READ-ONLY reporting/analytics layer, NO models of its own
│       │                          # (nothing here creates a sale, adjusts stock, or posts a journal entry)
│       ├── dates.py                  # Period (business-timezone-aware) + calculate_growth/safe_divide/safe_percentage
│       ├── params.py, constants.py, resolvers.py, exports.py (CSVExportMixin)
│       ├── selectors/                 # one module per domain — pure, DB-aggregated functions, e.g.
│       │                            # sales.py, products.py, inventory.py, purchasing.py, customers.py,
│       │                            # returns.py, expenses.py, financial.py (thin Phase 17 wrapper),
│       │                            # payments.py, employees.py, promotions.py, loyalty.py, branches.py, dashboard.py
│       ├── views/, urls.py            # ~45 thin read-only APIViews, one `reports.<domain>.view` permission each
│       └── tests/                    # per-domain correctness-against-source, zero-division safety, tenant
│                                      # isolation (incl. malicious cross-tenant filter ids), RBAC (incl. the
│                                      # Cashier-never-sees-profit requirement), query-count/performance
│   ├── notifications/             # Phase 22 — event-driven notifications/alerts; ONE Notification model backs
│       │                          # both (spec section 5) — alert-shaped is DERIVED from notification_type
│       │                          # (constants.ALERT_TYPES), never a stored boolean
│       ├── models/                   # notification.py, rule.py (AlertRule), preference.py (NotificationSettings
│       │                            # + NotificationTypePreference), delivery.py (NotificationDelivery), template.py
│       ├── choices.py, constants.py, default_templates.py
│       ├── events.py                 # NotificationEvent + emit_event() — the one event interface every signal uses
│       ├── services.py               # create_notification() — the ONE insert point; mark_read/dismiss/
│       │                            # acknowledge/resolve (always per-recipient); render_notification() (safe
│       │                            # {{var}} substitution only); get_effective_channels() (CRITICAL types keep IN_APP)
│       ├── rules.py                  # resolve_effective_rule() (tenant AlertRule, else DEFAULT_ALERT_RULES),
│       │                            # evaluate_condition() (the ONLY place a comparison is interpreted), cooldown
│       ├── resolvers.py              # recipients_for_permission() — wraps apps.roles.engine.users_with_permission
│       ├── channels/                 # base.py (interface), in_app.py, email.py (IMPLEMENTED); push.py (stub only)
│       ├── tasks.py, periodic_checks.py, digest.py   # plain functions — no Celery anywhere in this project
│       ├── signals.py                # reacts to Sales/Inventory/Purchasing/Expenses/Returns/Payments/Accounts/
│       │                            # Login events — never edits any of those apps' own files
│       ├── management/commands/      # run_periodic_alert_checks, retry_notification_deliveries,
│       │                            # send_notification_digests, cleanup_notifications — cron-friendly
│       ├── views/, urls.py, serializers.py, filters.py, admin.py
│       └── tests/                    # lifecycle, alert rules, permissions, tenant isolation, channels
│                                      # (incl. on_commit/quiet-hours/retry), preferences, performance,
│                                      # per-domain signal wiring, security events, digests/cleanup, periodic checks
│   ├── documents/                 # Phase 23 — File (metadata, never bytes in Postgres) + Document (a business
│       │                          # record referencing a file) + Attachment (generic, allowlisted) + StorageUsage
│       ├── models/                   # file.py, document.py (Document, DocumentFile version history),
│       │                            # attachment.py (GenericForeignKey, registry-gated), quota.py (StorageUsage)
│       ├── choices.py, constants.py
│       ├── storage.py                # StorageBackend ABC + LocalStorageBackend — PRIVATE_STORAGE_ROOT (never a
│       │                            # URL pattern anywhere) vs PUBLIC_MEDIA_ROOT, S3/R2-ready
│       ├── validators.py             # real byte-signature sniffing + Pillow dimension checks — never trust
│       │                            # Content-Type/extension alone
│       ├── services.py               # upload_file() — the ONE insert point (quota-reserve -> storage write ->
│       │                            # File row); generate_thumbnail(); generate_*_document() (thin PDF wrappers,
│       │                            # idempotent per source record); is_file_referenced()/soft_delete_file()
│       ├── document_generators.py    # reportlab — invoice/receipt/PO/credit-note rendering, reuses source
│       │                            # records' OWN totals and numbering, never a second calculation
│       ├── registry.py               # ATTACHABLE entity allowlist (Supplier/Customer/PurchaseOrder/
│       │                            # GoodsReceipt/BusinessProfile) — never Expense/Employee (they already
│       │                            # have their own attachment model)
│       ├── resolvers.py, selectors.py, filters.py
│       ├── tasks.py                  # plain functions — cleanup_deleted_files, cleanup_expired_temporary_
│       │                            # documents, detect_orphan_files (report-only) — no Celery, cron-friendly
│       ├── management/commands/      # cleanup_documents --deleted/--temporary/--orphans
│       ├── views/, urls.py, serializers.py, admin.py
│       └── tests/                    # uploads, permissions, tenant isolation, file validation (incl. disguised/
│                                      # fake-content rejection), document generation (incl. financial-integrity/
│                                      # idempotency), storage (incl. simulated outage), security (path traversal/
│                                      # IDOR/inline-rendering), product media, generic attachments, quota (incl.
│                                      # real-thread concurrency)
│   └── settings/                  # Phase 24 — business configuration; NEVER duplicates an existing model
│       │                          # (Tenant/BusinessProfile/InventorySettings/PaymentMethod/DocumentSequence/
│       │                          # apps.notifications/apps.documents all reused, never copied — see
│       │                          # docs/settings/SETTINGS_ARCHITECTURE.md's own comparison table)
│       ├── models/                   # currency.py (system catalog), business.py, sales.py, purchase.py,
│       │                            # pos.py + document.py (branch-override pattern), tax.py (flags only — no
│       │                            # tax-rate engine exists anywhere in this project), ecommerce.py (Store,
│       │                            # StoreAPICredential), numbering.py (DocumentPrefix), user_preference.py,
│       │                            # change_log.py (SettingsChangeLog — sensitive scopes only)
│       ├── choices.py, resolvers.py, selectors.py
│       ├── services.py               # the ONE place a settings row is ever created/updated; resolve_document_
│       │                            # prefix()/resolve_pos_settings()/resolve_document_settings() — the ONLY
│       │                            # place each hierarchy is ever resolved; _validate_currency_change() (spec
│       │                            # section 70 — blocks once real financial history exists)
│       ├── management/commands/      # seed_currencies (auto-run via post_migrate, mirrors seed_units/seed_rbac)
│       ├── views.py, urls.py, serializers.py, admin.py
│       └── tests/                    # tenant settings (incl. currency protection), branch overrides, RBAC,
│                                      # tax (incl. "no rate engine" + display-only proof), currency, numbering
│                                      # (incl. concurrency + "never renumbers"), POS settings, tenant isolation
├── common/                    # Cross-cutting, reusable code — no business logic
│   ├── exceptions/            # Centralized DRF exception handler + base ApplicationError
│   ├── middleware/            # (empty — reserved for future cross-cutting middleware)
│   ├── mixins.py              # SuccessEnvelopeMixin (project-wide response envelope)
│   ├── pagination/            # StandardResultsSetPagination
│   ├── permissions/           # IsSuperAdmin (generic platform-administrator check)
│   ├── utilities/             # APIResponse success-envelope helper; dates.py:add_months() (Phase 17 —
│   │                          # promoted from apps.expenses's own Phase 16 recurring-schedule helper)
│   └── validators/            # COUNTRY/CURRENCY/LANGUAGE code + timezone validators (Phase 05);
│                              # validate_quantity_precision() (Unit-aware, promoted from apps.inventory in Phase 09)
├── tests/
│   └── test_health.py
├── requirements/
│   ├── base.txt
│   ├── development.txt
│   └── production.txt
├── logs/                      # Rotating application log files (gitignored contents)
├── staticfiles/ mediafiles/   # collectstatic / uploaded-media targets (gitignored)
├── frontend/                  # Phase 26 — React/TypeScript ERP frontend, a SEPARATE Vite
│   │                          # project; consumes the backend above via /api/v1/ only, never
│   │                          # touches PostgreSQL/Django directly (Development Rule 1)
│   ├── src/
│   │   ├── app/                  # router (route tree + guards), providers/ (Query, Tenant/RBAC)
│   │   ├── auth/                  # AuthContext — session bootstrap, in-memory access token
│   │   ├── permissions/           # useCan()/<Can> — reads GET /tenants/current/ only
│   │   ├── api/                   # client.ts (the one axios instance), services/*.ts (one per resource)
│   │   ├── components/            # ui/ (design system), tables/ (DataTable), layout/, patterns/
│   │   ├── features/              # dashboard/, products/, inventory/, pos/, settings/, ... (one per module)
│   │   ├── hooks/, types/, utils/, constants/
│   │   └── test/                  # vitest setup
│   ├── vite.config.ts, tsconfig*.json, package.json
│   └── .env.example
├── .env / .env.example
├── .gitignore
├── pytest.ini
├── Dockerfile
└── docker-compose.yml
```

**Structural note (deviation from the originally suggested layout):** the
health check and API-versioning routes live under `config/api/v1/`
instead of inside a dedicated app under `apps/`. `apps/` is reserved for
future business domains (products, tenants, sales, ...); the health check
and version dispatch are platform infrastructure, not a business module,
so they stay in `config/` alongside the rest of the project wiring.

## Environment Setup

1. Copy the example environment file and fill in real values:

   ```bash
   cp .env.example .env
   ```

2. Generate a real `DJANGO_SECRET_KEY`:

   ```bash
   python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
   ```

3. Never commit `.env`. `.gitignore` already excludes it.

## PostgreSQL Setup

Local (non-Docker):

```bash
createdb erpfornepal
createuser erpfornepal --pwprompt
# grant the user access to the database, e.g. via psql:
psql -d erpfornepal -c "GRANT ALL PRIVILEGES ON DATABASE erpfornepal TO erpfornepal;"
```

Match `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` /
`POSTGRES_HOST` / `POSTGRES_PORT` in `.env` to whatever you created.
SQLite is not supported anywhere in this project, by design.

## Installation

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements/development.txt
```

## Running the Development Server

```bash
python manage.py migrate
python manage.py runserver
```

`manage.py` defaults `DJANGO_SETTINGS_MODULE` to
`config.settings.development` when it isn't already set, so the command
above is enough for local work. Deployments must set
`DJANGO_SETTINGS_MODULE=config.settings.production` explicitly.

## Running Tests

Either pytest (configured via `pytest.ini` to use `config.settings.test`):

```bash
pytest
```

or the Django test runner (point it at the same fast test settings —
otherwise it defaults to `config.settings.development`'s full-strength
password hasher, which makes a suite that creates many users far slower
for no benefit in a test run):

```bash
DJANGO_SETTINGS_MODULE=config.settings.test python manage.py test
```

## API

All API routes are versioned under `/api/v1/`.

| Method | Endpoint                            | Auth required | Description |
|--------|--------------------------------------|:---:|---|
| GET    | `/api/v1/health/`                    | No  | Liveness check → `{"status": "ok"}` |
| POST   | `/api/v1/auth/register/`             | No  | Create an account (sends a verification email) |
| POST   | `/api/v1/auth/login/`                | No  | Returns an access token + user profile; sets the refresh cookie |
| POST   | `/api/v1/auth/token/refresh/`        | No¹ | Reads the refresh cookie → new access token (rotates the cookie) |
| POST   | `/api/v1/auth/logout/`               | Yes | Revokes the current session (or all, with `{"all_devices": true}`) |
| GET    | `/api/v1/auth/me/`                   | Yes | The authenticated user's own safe profile |
| POST   | `/api/v1/auth/email/verify/`         | No  | Verify an email address from a `{"token": "..."}` link |
| POST   | `/api/v1/auth/email/resend/`         | No  | Resend a verification email (rate-limited, non-enumerating) |
| POST   | `/api/v1/auth/password/forgot/`      | No  | Request a reset email (always a generic response) |
| POST   | `/api/v1/auth/password/reset/`       | No  | Reset via `{"token", "new_password"}` (revokes all sessions) |
| POST   | `/api/v1/auth/password/change/`      | Yes | Change password; requires `current_password` (revokes all sessions) |
| GET    | `/api/v1/tenants/`                   | Yes | List tenants you're an active member of (all tenants, if Super Admin) |
| POST   | `/api/v1/tenants/`                   | Yes† | Create a tenant; creator becomes its Owner (Super Admin only†) |
| GET    | `/api/v1/tenants/{id}/`              | Yes | Retrieve a tenant — 404 if you're not an active member |
| PATCH  | `/api/v1/tenants/{id}/`              | Yes† | Update a tenant (Owner member or Super Admin only†) |
| GET    | `/api/v1/tenants/current/`           | Yes | Resolve the tenant selected via the `X-Tenant-ID` header — now also returns `roles` + `permissions` |
| GET    | `/api/v1/tenants/{id}/members/`      | Yes | List a tenant's memberships (active members only), each with its RBAC `rbac_roles` |
| GET    | `/api/v1/permissions/`               | Yes | The full, read-only permission catalog (unpaginated) |
| GET    | `/api/v1/roles/`                     | Yes | System roles, plus the `X-Tenant-ID` tenant's own custom roles if the header is set |
| POST   | `/api/v1/roles/`                     | Yes‡ | Create a custom role for the `X-Tenant-ID` tenant (needs `roles.role.create`) |
| GET    | `/api/v1/roles/{id}/`                | Yes | Retrieve a role — 404 if it's a foreign tenant's custom role |
| PATCH  | `/api/v1/roles/{id}/`                | Yes‡ | Update a custom role's name/permissions (needs `roles.role.update`; system roles rejected) |
| DELETE | `/api/v1/roles/{id}/`                | Yes‡ | Deactivate a custom role (needs `roles.role.delete`; blocked if system or still assigned) |
| PATCH  | `/api/v1/tenants/{tid}/members/{mid}/roles/` | Yes‡ | `{"action": "assign"\|"remove", "role_code": "..."}` (needs `roles.assignment.manage`) |
| GET    | `/api/v1/business/`                  | Yes‡ | The `X-Tenant-ID` tenant's business profile (needs `business.business.view`) |
| POST   | `/api/v1/business/`                  | Yes‡ | Create it (one per tenant; needs `business.business.create`) |
| PATCH  | `/api/v1/business/`                  | Yes‡ | Update it (needs `business.business.update`) |
| GET/POST | `/api/v1/branches/`                 | Yes‡ | List / create branches for the `X-Tenant-ID` tenant's business |
| GET/PATCH/DELETE | `/api/v1/branches/{id}/`  | Yes‡ | Retrieve/update/deactivate (DELETE deactivates, never hard-deletes) |
| GET/POST | `/api/v1/warehouses/`               | Yes‡ | List / create warehouses; `?is_active=`, `?branch=<id>` filters |
| GET/PATCH/DELETE | `/api/v1/warehouses/{id}/` | Yes‡ | Retrieve/update/deactivate |
| GET/POST | `/api/v1/products/`                | Yes‡ | `?category=` `?brand=` `?status=` `?sku=` `?barcode=` `?search=` `?ordering=` |
| GET/PATCH/DELETE | `/api/v1/products/{id}/` | Yes‡ | DELETE archives (status → `archived`), never a hard delete |
| POST   | `/api/v1/products/{id}/activate/`    | Yes‡ | `draft`/`inactive` → `active` |
| POST   | `/api/v1/products/{id}/deactivate/`  | Yes‡ | `active` → `inactive` |
| GET/POST | `/api/v1/products/{id}/images/`    | Yes‡ | List / add an image; the first added becomes primary automatically |
| DELETE | `/api/v1/products/{id}/images/{img}/`| Yes‡ | Remove an image (needs `products.media.manage`) |
| POST   | `.../images/{img}/set-primary/`      | Yes‡ | Atomically promote one image to primary |
| GET/POST | `/api/v1/categories/`              | Yes‡ | Hierarchical — `parent_id` optional, same-tenant only |
| GET/PATCH/DELETE | `/api/v1/categories/{id}/` | Yes‡ | DELETE deactivates; existing products keep their category |
| GET/POST | `/api/v1/brands/`                  | Yes‡ | |
| GET/PATCH/DELETE | `/api/v1/brands/{id}/`    | Yes‡ | |
| GET/POST | `/api/v1/units/`                   | Yes‡ | System units (PCS, KG, ...) + this tenant's own custom units |
| GET/PATCH/DELETE | `/api/v1/units/{id}/`     | Yes‡ | System units are read-only (400 on write) |
| GET/POST | `/api/v1/attributes/`              | Yes‡ | `data_type`: text/number/boolean/date/choice |
| GET/PATCH/DELETE | `/api/v1/attributes/{id}/`| Yes‡ | |
| GET/POST | `/api/v1/attribute-options/`       | Yes‡ | Options for a CHOICE, variant-usable attribute (`attribute_id`, `value`) |
| GET/PATCH/DELETE | `/api/v1/attribute-options/{id}/` | Yes‡ | DELETE deactivates |
| GET/POST | `/api/v1/variants/`                | Yes‡ | `?product=` `?sku=` `?barcode=` `?status=` `?search=` `?ordering=` |
| GET/PATCH/DELETE | `/api/v1/variants/{id}/` | Yes‡ | DELETE archives (status → `archived`), never a hard delete |
| POST   | `/api/v1/variants/{id}/activate/`    | Yes‡ | `draft`/`inactive` → `active` |
| POST   | `/api/v1/variants/{id}/deactivate/`  | Yes‡ | `active` → `inactive` |
| GET/POST | `/api/v1/variants/{id}/images/`    | Yes‡ | List / add a variant-specific image; the first added becomes primary automatically |
| DELETE | `/api/v1/variants/{id}/images/{img}/`| Yes‡ | Remove an image (needs `products.variant_media.manage`) |
| POST   | `.../variants/{id}/images/{img}/set-primary/` | Yes‡ | Atomically promote one image to primary |
| GET    | `/api/v1/products/{id}/variants/`    | Yes‡ | Read-only, paginated list of one product's variants (nested under the parent) |
| GET    | `/api/v1/inventory/`                 | Yes‡ | `?warehouse=` `?branch=` `?product=` `?variant=` `?sku=` `?barcode=` `?category=` `?brand=` `?is_active=` `?low_stock=true` `?search=` `?ordering=` |
| GET    | `/api/v1/inventory/{id}/`            | Yes‡ | A single warehouse+item balance — on_hand/reserved/available, reorder level |
| PATCH  | `/api/v1/inventory/{id}/settings/`   | Yes‡ | `reorder_level` / `reorder_quantity` / `allow_negative_stock` only — never a quantity field |
| GET    | `/api/v1/inventory/low-stock/`       | Yes‡ | Same filters as the list, pre-filtered to `available_quantity <= reorder_level` |
| GET    | `/api/v1/inventory/movements/`       | Yes‡ | Read-only ledger — `?warehouse=` `?product=` `?variant=` `?sku=` `?movement_type=` `?reference_type=` `?date_from=` `?date_to=` `?search=` `?ordering=` |
| GET    | `/api/v1/inventory/movements/{id}/`  | Yes‡ | A single immutable movement row |
| POST   | `/api/v1/inventory/opening-stock/`   | Yes‡ | `{warehouse_id, product_id\|variant_id, quantity}` — once per item per warehouse |
| POST   | `/api/v1/inventory/receive/`         | Yes‡ | Generic receiving — NOT the Purchasing module; a future Purchasing phase calls this same service |
| POST   | `/api/v1/inventory/adjust/`          | Yes‡ | `{..., direction: "in"\|"out", quantity, reason}` — `reason` always required |
| GET/POST | `/api/v1/inventory/transfers/`     | Yes‡ | Warehouse-to-warehouse transfer; `lines: [{product_id\|variant_id, quantity}, ...]` |
| GET/PATCH | `/api/v1/inventory/transfers/{id}/` | Yes‡ | PATCH (lines/notes/reference) only while `DRAFT` |
| POST   | `.../transfers/{id}/approve/`        | Yes‡ | `DRAFT` → `APPROVED` |
| POST   | `.../transfers/{id}/complete/`       | Yes‡ | `APPROVED` → `COMPLETED` — the atomic TRANSFER_OUT + TRANSFER_IN dual movement |
| POST   | `.../transfers/{id}/cancel/`         | Yes‡ | From `DRAFT`/`APPROVED`/`IN_TRANSIT` — no stock effect |
| GET/POST | `/api/v1/inventory/reservations/`  | Yes‡ | Reserves `reserved_quantity` only — never touches `on_hand_quantity` |
| POST   | `.../reservations/{id}/release/`     | Yes‡ | Ties the release to the specific reservation |
| GET/POST | `/api/v1/inventory/counts/`        | Yes‡ | `items: [{product_id\|variant_id}, ...]` — `counted_quantity` starts blank per line |
| POST   | `.../counts/{id}/count-lines/`       | Yes‡ | Sets/updates `counted_quantity` per line; moves `DRAFT` → `IN_PROGRESS` |
| POST   | `.../counts/{id}/finalize/`          | Yes‡ | Computes `expected`/`difference` fresh per line, posts an adjustment, locks against double-finalize |
| POST   | `.../counts/{id}/cancel/`            | Yes‡ | Not possible once `COMPLETED` |
| GET/PATCH | `/api/v1/inventory/settings/`     | Yes‡ | Per-tenant `default_allow_negative_stock` — the creation-time default new balances inherit |
| GET/POST | `/api/v1/suppliers/`               | Yes‡ | `?status=` `?supplier_type=` `?is_preferred=` `?country=` `?city=` `?search=` `?ordering=` |
| GET/PATCH/DELETE | `/api/v1/suppliers/{id}/` | Yes‡ | DELETE archives, never a hard delete |
| POST   | `/api/v1/suppliers/{id}/activate/`   | Yes‡ | `inactive`/`suspended` → `active` |
| POST   | `/api/v1/suppliers/{id}/deactivate/` | Yes‡ | → `inactive` |
| POST   | `/api/v1/suppliers/{id}/suspend/`    | Yes‡ | → `suspended` (temporarily blocked, always reversible) |
| GET/POST | `/api/v1/suppliers/{id}/contacts/` | Yes‡ | Nested list/create — resolves & validates the supplier from the URL |
| GET/POST | `/api/v1/suppliers/{id}/addresses/`| Yes‡ | Nested list/create |
| GET/PATCH/DELETE | `/api/v1/supplier-contacts/{id}/` | Yes‡ | `?supplier=` filters the list; DELETE deactivates; PATCH `{"is_primary": true}` atomically promotes |
| GET/PATCH/DELETE | `/api/v1/supplier-addresses/{id}/` | Yes‡ | Same shape as contacts |
| GET/POST | `/api/v1/supplier-products/`       | Yes‡ | `?supplier=` `?product=` `?variant=` `?is_preferred=` `?is_active=` `?search=` `?ordering=` |
| GET/PATCH/DELETE | `/api/v1/supplier-products/{id}/` | Yes‡ | DELETE deactivates; PATCH `{"is_preferred": true}` atomically promotes for that sellable item |
| GET    | `/api/v1/products/{id}/suppliers/`   | Yes‡ | Read-only — which suppliers can supply this simple product |
| GET    | `/api/v1/variants/{id}/suppliers/`   | Yes‡ | Read-only — which suppliers can supply this specific variant |
| GET/POST | `/api/v1/purchase-orders/`         | Yes‡ | `?supplier=` `?warehouse=` `?status=` `?currency=` `?po_number=` `?order_date_from/to=` `?expected_delivery_from/to=` `?search=` `?ordering=` |
| GET/PATCH | `/api/v1/purchase-orders/{id}/`   | Yes‡ | PATCH: commercial fields only while `DRAFT`; notes always (until terminal) |
| POST   | `.../purchase-orders/{id}/submit/`   | Yes‡ | `DRAFT` → `SUBMITTED` (requires at least one line) |
| POST   | `.../purchase-orders/{id}/approve/`  | Yes‡ | `SUBMITTED` → `APPROVED` |
| POST   | `.../purchase-orders/{id}/send/`     | Yes‡ | `APPROVED` → `SENT` |
| POST   | `.../purchase-orders/{id}/cancel/`   | Yes‡ | From `DRAFT`/`SUBMITTED`/`APPROVED`/`SENT` only — never once any quantity is received |
| POST   | `.../purchase-orders/{id}/close/`    | Yes‡ | `RECEIVED` → `CLOSED` only, always explicit, never automatic |
| GET/POST | `.../purchase-orders/{id}/lines/`  | Yes‡ | List / add a line — add only while `DRAFT` |
| PATCH/DELETE | `.../lines/{line_id}/`        | Yes‡ | Update/remove a line — only while `DRAFT` |
| GET/POST | `/api/v1/goods-receipts/`          | Yes‡ | `?purchase_order=` `?supplier=` `?warehouse=` `?status=` `?receipt_number=` `?search=` `?ordering=` |
| GET/PATCH | `/api/v1/goods-receipts/{id}/`    | Yes‡ | PATCH (notes/delivery note) only while `DRAFT` |
| POST   | `.../goods-receipts/{id}/post/`      | Yes‡ | `DRAFT` → `POSTED` — the one call that invokes Phase 08's `receive_stock()` |
| POST   | `.../goods-receipts/{id}/cancel/`    | Yes‡ | `DRAFT` → `CANCELLED` only; a `POSTED` receipt is never cancellable (see Phase 10 section) |
| GET/POST | `/api/v1/customers/`               | Yes‡ | `?customer_type=` `?status=` `?customer_group=` `?country=` `?city=` `?preferred_contact_method=` `?created_from/to=` `?search=` `?ordering=` — list response is intentionally lean (spec section 35) |
| GET/PATCH/DELETE | `/api/v1/customers/{id}/` | Yes‡ | Full detail shape; DELETE archives — reversible, unlike every other resource's terminal archive (see Phase 11 section) |
| POST   | `/api/v1/customers/{id}/activate/`   | Yes‡ | `inactive`/`suspended`/`archived` → `active` |
| POST   | `/api/v1/customers/{id}/deactivate/` | Yes‡ | `active` → `inactive` |
| POST   | `/api/v1/customers/{id}/suspend/`    | Yes‡ | `active` → `suspended` |
| POST   | `/api/v1/customers/{id}/archive/`    | Yes‡ | `active` → `archived` (same effect as DELETE) |
| GET/POST | `/api/v1/customers/{id}/addresses/`| Yes‡ | Nested list/create |
| GET/PATCH/DELETE | `/api/v1/customer-addresses/{id}/` | Yes‡ | `?customer=` filters the list; DELETE deactivates; PATCH `{"is_primary": true}` promotes within that address's own type only |
| GET/POST | `/api/v1/customer-groups/`         | Yes‡ | `?is_active=` |
| GET/PATCH/DELETE | `/api/v1/customer-groups/{id}/` | Yes‡ | DELETE deactivates — historical customers keep their FK (`PROTECT`) |
| POST   | `/api/v1/customers/duplicate-check/` | Yes‡ | `{email, phone, mobile_phone, first_name, last_name, company_name, exclude_customer_id}` — returns possible matches only, never blocks/merges |
| GET/POST | `/api/v1/sales-orders/`            | Yes‡ | `?customer=` `?branch=` `?warehouse=` `?status=` `?currency=` `?order_number=` `?order_date_from/to=` `?created_by=` `?search=` `?ordering=` |
| GET/PATCH | `/api/v1/sales-orders/{id}/`      | Yes‡ | PATCH: commercial fields only while `DRAFT`; notes always (until terminal) |
| POST   | `.../sales-orders/{id}/confirm/`     | Yes‡ | `DRAFT` → `CONFIRMED` — reserves stock for every line, all-or-nothing |
| POST   | `.../sales-orders/{id}/cancel/`      | Yes‡ | From `DRAFT`/`CONFIRMED`/`PROCESSING` only — never once any quantity is fulfilled; releases any active reservations |
| POST   | `.../sales-orders/{id}/close/`       | Yes‡ | `FULFILLED` → `CLOSED` only, always explicit, never automatic |
| GET/POST | `.../sales-orders/{id}/lines/`     | Yes‡ | Add only while `DRAFT`; `unit_price` different from the computed price requires `sales.order.override_price` |
| PATCH/DELETE | `.../lines/{line_id}/`         | Yes‡ | Update/remove a line — only while `DRAFT` |
| GET/POST | `/api/v1/sales-fulfillments/`      | Yes‡ | `?sales_order=` `?customer=` `?warehouse=` `?status=` `?search=` `?ordering=` |
| GET/PATCH | `/api/v1/sales-fulfillments/{id}/` | Yes‡ | PATCH (notes) only while `DRAFT` |
| POST   | `.../sales-fulfillments/{id}/post/`  | Yes‡ | `DRAFT` → `POSTED` — the one call that invokes Phase 08's `sell_stock()` + releases the line's reservation |
| POST   | `.../sales-fulfillments/{id}/cancel/`| Yes‡ | `DRAFT` → `CANCELLED` only; a `POSTED` fulfillment is never cancellable (see Phase 12 section) |
| GET/POST | `/api/v1/pos/registers/`           | Yes‡ | `?is_active=` `?branch=` |
| GET/PATCH/DELETE | `/api/v1/pos/registers/{id}/` | Yes‡ | DELETE deactivates, never a hard delete |
| POST   | `.../pos/registers/{id}/activate/`   | Yes‡ | |
| POST   | `.../pos/registers/{id}/deactivate/` | Yes‡ | |
| GET    | `/api/v1/pos/sessions/`             | Yes‡ | `?register=` `?cashier=` `?status=` |
| POST   | `/api/v1/pos/sessions/open/`        | Yes‡ | `{register_id, opening_cash, notes}` — fails on an inactive register or one with an already-open session |
| GET    | `/api/v1/pos/sessions/{id}/`        | Yes‡ | |
| POST   | `.../pos/sessions/{id}/close/`      | Yes‡ | `{closing_cash, notes}` — `expected_cash`/`cash_difference` always server-computed |
| GET    | `.../pos/sessions/{id}/summary/`    | Yes‡ | Sales/cash summary for this session (spec section 31) |
| GET    | `.../pos/sessions/{id}/cash-movements/` | Yes‡ | |
| POST   | `.../pos/sessions/{id}/cash-in/`    | Yes‡ | `{amount, reason, reference}` |
| POST   | `.../pos/sessions/{id}/cash-out/`   | Yes‡ | `{amount, reason, reference}` |
| GET    | `/api/v1/pos/products/search/`      | Yes‡ | `?q=` `?warehouse_id=` — barcode/SKU/name across Product + ProductVariant, active only |
| GET    | `/api/v1/pos/products/barcode/{barcode}/` | Yes‡ | `?warehouse_id=` — exact match, product barcode checked before variant barcode |
| GET/POST | `/api/v1/pos/carts/`               | Yes‡ | `?session=` `?status=` `?customer=` |
| GET/PATCH/DELETE | `/api/v1/pos/carts/{id}/`  | Yes‡ | DELETE cancels, never a hard delete |
| GET/POST | `.../pos/carts/{id}/items/`        | Yes‡ | `unit_price_override` needs `sales.order.override_price`; non-zero `discount_amount` needs `pos.discount.apply` |
| PATCH/DELETE | `.../items/{item_id}/`         | Yes‡ | |
| POST   | `.../pos/carts/{id}/hold/`          | Yes‡ | `DRAFT` → `HELD` |
| POST   | `.../pos/carts/{id}/resume/`        | Yes‡ | `HELD` → `DRAFT` — the one two-way status flip in this project |
| POST   | `.../pos/carts/{id}/cancel/`        | Yes‡ | Same effect as DELETE |
| POST   | `.../pos/carts/{id}/checkout/`      | Yes‡ | Create → confirm → fulfill → post → pay, atomically, via Phase 12+14 services — returns `{cart, sales_order, fulfillment_number, payment}` |
| GET/POST | `/api/v1/payments/`                | Yes‡ | `?sales_order=` `?status=` — POST lazily get-or-creates a `Payment` for `{sales_order_id}` |
| GET    | `/api/v1/payments/{id}/`            | Yes‡ | Includes the full `PaymentTransaction` history |
| POST   | `.../payments/{id}/process/`        | Yes‡ | `{payment_method_id, amount, amount_tendered?, provider_id?, idempotency_key?}` — records + settles one PAYMENT transaction |
| POST   | `.../payments/{id}/cancel/`         | Yes‡ | Only while `amount_paid` is still 0 |
| POST   | `.../payments/{id}/refund/`         | Yes‡ | `{transaction_id, amount, reason?, idempotency_key?}` — needs `payments.refund.approve`, not `.create` (see Payments section) |
| GET    | `.../payments/{id}/transactions/`   | Yes‡ | |
| GET    | `/api/v1/payments/transactions/`    | Yes‡ | `?payment=` `?status=` `?transaction_type=` — read-only |
| GET/POST | `/api/v1/payments/methods/`        | Yes‡ | Lists system (`tenant=null`) + tenant-custom methods |
| GET/PATCH/DELETE | `/api/v1/payments/methods/{id}/` | Yes‡ | A system method (`is_system=true`) rejects every write |
| POST   | `.../payments/methods/{id}/activate/` | Yes‡ | |
| POST   | `.../payments/methods/{id}/deactivate/` | Yes‡ | |
| GET/POST | `/api/v1/payments/providers/`      | Yes‡ | |
| GET/PATCH/DELETE | `/api/v1/payments/providers/{id}/` | Yes‡ | DELETE deactivates, never a hard delete |
| POST   | `/api/v1/payments/webhooks/{provider_code}/` | No | Unauthenticated by necessity; always rejects in Phase 14 — see Payments section |
| GET/POST | `/api/v1/returns/`                 | Yes‡ | `?sales_order=` `?status=` |
| GET/DELETE | `/api/v1/returns/{id}/`          | Yes‡ | DELETE only while `DRAFT` — cancels via the lifecycle |
| GET/POST | `.../returns/{id}/lines/`          | Yes‡ | Only while `DRAFT` — claims `SalesOrderLine.returned_quantity` immediately |
| DELETE | `.../returns/{id}/lines/{line_id}/` | Yes‡ | `DRAFT` only — releases the claim |
| POST   | `.../returns/{id}/submit/`          | Yes‡ | `DRAFT` → `REQUESTED` |
| POST   | `.../returns/{id}/approve/`         | Yes‡ | `REQUESTED` → `APPROVED` |
| POST   | `.../returns/{id}/reject/`          | Yes‡ | `{rejection_reason}` required — `REQUESTED`/`APPROVED` → `REJECTED`, releases the claim |
| POST   | `.../returns/{id}/receive/`         | Yes‡ | `APPROVED` → `RECEIVED` — posts Phase 08 `return_stock()` per restockable line |
| POST   | `.../returns/{id}/complete/`        | Yes‡ | `RECEIVED` → `COMPLETED` — issues the refund via Phase 14's `create_refund()`/`process_refund()` |
| POST   | `.../returns/{id}/cancel/`          | Yes‡ | `DRAFT`/`REQUESTED`/`APPROVED` → `CANCELLED`, releases the claim; unavailable once `RECEIVED` |
| GET/POST | `/api/v1/returns/reasons/`         | Yes‡ | Lists system + tenant-custom reasons |
| GET/PATCH/DELETE | `/api/v1/returns/reasons/{id}/` | Yes‡ | A system reason (`is_system=true`) rejects every write |
| POST   | `.../returns/reasons/{id}/activate/` | Yes‡ | |
| POST   | `.../returns/reasons/{id}/deactivate/` | Yes‡ | |
| GET/POST | `/api/v1/expenses/`                | Yes‡ | `?category= ?payee= ?supplier= ?branch= ?warehouse= ?status= ?payment_method= ?currency= ?created_by= ?approved_by= ?expense_date_from= ?expense_date_to= ?min_amount= ?max_amount= ?search= ?ordering=` |
| GET/PATCH/DELETE | `/api/v1/expenses/{id}/`  | Yes‡ | PATCH/DELETE only while `DRAFT` (`notes`/`internal_notes` stay editable at any status) |
| POST   | `.../expenses/{id}/submit/`         | Yes‡ | `DRAFT`/`REJECTED` → `SUBMITTED` |
| POST   | `.../expenses/{id}/approve/`        | Yes‡ | `SUBMITTED` → `APPROVED` — rejects self-approval unless `expenses.expense.approve_own` |
| POST   | `.../expenses/{id}/reject/`         | Yes‡ | `{rejection_reason}` required — `SUBMITTED` → `REJECTED` |
| POST   | `.../expenses/{id}/pay/`            | Yes‡ | `{payment_method_id?, payment_reference?}` — `APPROVED` → `PAID` |
| POST   | `.../expenses/{id}/cancel/`         | Yes‡ | `DRAFT`/`SUBMITTED`/`APPROVED`/`REJECTED` → `CANCELLED`; unavailable once `PAID` |
| GET/POST | `.../expenses/{id}/attachments/`   | Yes‡ | POST needs `expenses.attachment.upload`; GET needs `expenses.attachment.view` |
| DELETE | `/api/v1/expense-attachments/{id}/` | Yes‡ | |
| GET/POST | `/api/v1/expense-categories/`      | Yes‡ | `?is_active= ?parent=` |
| GET/PATCH/DELETE | `/api/v1/expense-categories/{id}/` | Yes‡ | DELETE deactivates, never a hard delete |
| POST   | `.../expense-categories/{id}/activate/` | Yes‡ | |
| POST   | `.../expense-categories/{id}/deactivate/` | Yes‡ | |
| GET/POST | `/api/v1/expense-payees/`          | Yes‡ | `?is_active= ?payee_type=` |
| GET/PATCH/DELETE | `/api/v1/expense-payees/{id}/` | Yes‡ | DELETE deactivates, never a hard delete |
| POST   | `.../expense-payees/{id}/activate/` | Yes‡ | |
| POST   | `.../expense-payees/{id}/deactivate/` | Yes‡ | |
| GET/POST | `/api/v1/recurring-expenses/`      | Yes‡ | `?is_active= ?category= ?frequency=` |
| GET/PATCH/DELETE | `/api/v1/recurring-expenses/{id}/` | Yes‡ | DELETE deactivates, never a hard delete |
| POST   | `.../recurring-expenses/{id}/generate/` | Yes‡ | On-demand generation — same idempotent path the management command uses |
| GET/POST | `/api/v1/accounting/accounts/`     | Yes‡ | `?account_type= ?parent= ?is_active= ?search= ?ordering=` |
| GET/PATCH/DELETE | `/api/v1/accounting/accounts/{id}/` | Yes‡ | DELETE deactivates, never a hard delete |
| POST   | `.../accounting/accounts/{id}/activate/` | Yes‡ | |
| GET/POST | `/api/v1/accounting/fiscal-years/`  | Yes‡ | `?status= ?is_current=` — POST auto-generates monthly periods |
| GET/PATCH | `.../fiscal-years/{id}/`          | Yes‡ | |
| POST   | `.../fiscal-years/{id}/close/`      | Yes‡ | Requires every period already closed |
| GET    | `/api/v1/accounting/periods/`       | Yes‡ | `?fiscal_year= ?status=` — read-only except lifecycle actions; no `.create` (auto-generated) |
| POST   | `.../periods/{id}/open/`            | Yes‡ | Controlled reopening of a closed period |
| POST   | `.../periods/{id}/close/`           | Yes‡ | |
| GET/POST | `/api/v1/accounting/journals/`     | Yes‡ | `?status= ?source_type= ?account= ?entry_date_from= ?entry_date_to= ?search= ?ordering=` |
| GET    | `.../journals/{id}/`                | Yes‡ | |
| GET/POST | `.../journals/{id}/lines/`         | Yes‡ | Only while `DRAFT` |
| DELETE | `.../journals/{id}/lines/{line_id}/` | Yes‡ | `DRAFT` only |
| POST   | `.../journals/{id}/post/`           | Yes‡ | `DRAFT` → `POSTED` — the full 11-step checklist (spec section 15) |
| POST   | `.../journals/{id}/reverse/`        | Yes‡ | `{entry_date?, description?}` — creates+posts a new, opposite-signed journal |
| GET/POST | `/api/v1/accounting/mappings/`     | Yes‡ | POST upserts — one mapping per `(tenant, mapping_type)` |
| GET/DELETE | `.../mappings/{mapping_type}/`   | Yes‡ | DELETE deactivates |
| GET    | `/api/v1/accounting/reports/general-ledger/` | Yes‡ | `?account=<id>` required, `?date_from= ?date_to=` |
| GET    | `/api/v1/accounting/reports/trial-balance/` | Yes‡ | `?as_of_date=` |
| GET    | `/api/v1/accounting/reports/profit-loss/` | Yes‡ | `?date_from= ?date_to=` both required |
| GET    | `/api/v1/accounting/reports/balance-sheet/` | Yes‡ | `?as_of_date=` |
| GET/POST | `/api/v1/employees/`               | Yes‡ | `?department= ?position= ?branch= ?warehouse= ?manager= ?employment_type= ?employment_status= ?is_active= ?search= ?ordering=` |
| GET/PATCH/DELETE | `/api/v1/employees/{id}/` | Yes‡ | DELETE only if no lifecycle event has ever happened |
| POST   | `.../employees/{id}/activate/`      | Yes‡ | `SUSPENDED` → `ACTIVE` |
| POST   | `.../employees/{id}/suspend/`       | Yes‡ | `ACTIVE` → `SUSPENDED` |
| POST   | `.../employees/{id}/terminate/`     | Yes‡ | `{termination_reason}` required |
| POST   | `.../employees/{id}/resign/`        | Yes‡ | |
| POST   | `.../employees/{id}/retire/`        | Yes‡ | |
| POST   | `.../employees/{id}/assign-branch/` | Yes‡ | `{branch_id}` |
| POST   | `.../employees/{id}/assign-warehouse/` | Yes‡ | `{warehouse_id}` |
| POST   | `.../employees/{id}/link-user/`     | Yes‡ | `{user_id}` — never auto-created/deleted |
| POST   | `.../employees/{id}/unlink-user/`   | Yes‡ | Never deletes the `User` |
| GET/POST | `.../employees/{id}/addresses/`    | Yes‡ | |
| GET/POST | `.../employees/{id}/emergency-contacts/` | Yes‡ | |
| GET/POST | `.../employees/{id}/documents/`    | Yes‡ | |
| GET/POST | `.../employees/{id}/compensation/` | Yes‡ | Separately RBAC-gated — `employees.compensation.*` |
| GET/PATCH/DELETE | `/api/v1/employee-addresses/{id}/` | Yes‡ | DELETE deactivates |
| GET/PATCH/DELETE | `/api/v1/emergency-contacts/{id}/` | Yes‡ | DELETE deactivates |
| GET/DELETE | `/api/v1/employee-documents/{id}/` | Yes‡ | |
| GET/PATCH | `/api/v1/employee-compensation/{id}/` | Yes‡ | No DELETE — superseded via a new profile instead |
| GET/POST | `/api/v1/departments/`             | Yes‡ | `?is_active= ?parent=` |
| GET/PATCH/DELETE | `/api/v1/departments/{id}/` | Yes‡ | DELETE deactivates, never a hard delete |
| POST   | `.../departments/{id}/activate/`    | Yes‡ | |
| GET/POST | `/api/v1/job-positions/`           | Yes‡ | `?is_active= ?department=` |
| GET/PATCH/DELETE | `/api/v1/job-positions/{id}/` | Yes‡ | DELETE deactivates, never a hard delete |
| POST   | `.../job-positions/{id}/activate/`  | Yes‡ | |
| GET/POST | `/api/v1/promotions/`              | Yes‡ | `?status= ?promotion_type= ?channel_scope= ?search= ?ordering=` |
| GET/PATCH/DELETE | `/api/v1/promotions/{id}/` | Yes‡ | DELETE only if never used (see `services.delete_promotion`) |
| POST   | `.../promotions/{id}/activate/`     | Yes‡ | `DRAFT`/`PAUSED` → `ACTIVE` |
| POST   | `.../promotions/{id}/pause/`        | Yes‡ | `ACTIVE` → `PAUSED` |
| POST   | `.../promotions/{id}/archive/`      | Yes‡ | Terminal |
| GET/POST | `.../promotions/{id}/products/`    | Yes‡ | `{product_id}` — only while `DRAFT` |
| GET/POST | `.../promotions/{id}/variants/`    | Yes‡ | `{variant_id}` — only while `DRAFT` |
| GET/POST | `.../promotions/{id}/categories/`  | Yes‡ | `{category_id}` — only while `DRAFT` |
| GET/POST | `.../promotions/{id}/brands/`      | Yes‡ | `{brand_id}` — only while `DRAFT` |
| GET/POST | `.../promotions/{id}/customers/`   | Yes‡ | `{customer_id}` — only while `DRAFT` |
| GET/POST | `.../promotions/{id}/customer-groups/` | Yes‡ | `{customer_group_id}` — only while `DRAFT` |
| GET/POST | `.../promotions/{id}/branches/`    | Yes‡ | `{branch_id}` — only while `DRAFT` |
| DELETE | `.../promotions/{id}/{kind}/{target_id}/` | Yes‡ | Removes one target — only while `DRAFT` |
| GET    | `.../promotions/{id}/usage/`        | Yes‡ | Paginated `PromotionUsage` history for this promotion |
| GET/POST | `/api/v1/coupons/`                 | Yes‡ | `?promotion= ?is_active= ?search=` |
| GET/PATCH/DELETE | `/api/v1/coupons/{id}/` | Yes‡ | DELETE only if never used |
| POST   | `.../coupons/{id}/activate/`        | Yes‡ | |
| POST   | `.../coupons/{id}/deactivate/`      | Yes‡ | |
| GET    | `/api/v1/promotion-usages/`         | Yes‡ | `?promotion= ?customer= ?sales_order=` — read-only |
| POST   | `/api/v1/promotions/validate/`      | Yes‡ | Stateless preview — recalculates server-side, consumes no usage |
| GET/POST | `/api/v1/loyalty/programs/`        | Yes‡ | `?is_active= ?search=` |
| GET/PATCH/DELETE | `/api/v1/loyalty/programs/{id}/` | Yes‡ | DELETE only if never enrolled |
| POST   | `.../loyalty/programs/{id}/activate/` | Yes‡ | |
| POST   | `.../loyalty/programs/{id}/deactivate/` | Yes‡ | |
| GET/POST | `/api/v1/loyalty/tiers/`           | Yes‡ | `?program= ?is_active=` |
| GET/PATCH/DELETE | `/api/v1/loyalty/tiers/{id}/` | Yes‡ | DELETE only if no account currently holds it |
| GET/POST | `/api/v1/loyalty/accounts/`        | Yes‡ | `?customer= ?program= ?tier= ?status= ?search=` |
| GET/PATCH | `/api/v1/loyalty/accounts/{id}/`  | Yes‡ | PATCH accepts no fields — no safe direct mutation exists (spec section 18) |
| POST   | `.../loyalty/accounts/{id}/suspend/` | Yes‡ | |
| POST   | `.../loyalty/accounts/{id}/activate/` | Yes‡ | |
| POST   | `.../loyalty/accounts/{id}/close/`  | Yes‡ | |
| GET    | `.../loyalty/accounts/{id}/transactions/` | Yes‡ | Paginated, immutable ledger — read-only |
| POST   | `.../loyalty/accounts/{id}/adjust/` | Yes‡ | `{points, reason, is_bonus?}` — `loyalty.account.adjust` |
| POST   | `.../loyalty/accounts/{id}/redeem/` | Yes‡ | `{points, sales_order_id?, override?}` — `loyalty.account.redeem` |
| POST   | `/api/v1/loyalty/validate-redemption/` | Yes‡ | Stateless preview — never posts to the ledger |
| GET    | `/api/v1/customers/{customer_id}/loyalty/` | Yes‡ | Safe summary for the customer's default program |
| POST   | `.../customers/{customer_id}/loyalty/enroll/` | Yes‡ | `{program_id?}` — defaults to the business's default active program |
| GET    | `/api/v1/reports/dashboard/` | Yes‡ | `?compare` etc. — see `docs/reports/` for the full ~45-endpoint reference |
| GET    | `/api/v1/reports/sales/` (+ `trend/branches/warehouses/channels/payment-methods/cashiers/products/products/top/products/worst/categories/brands/variants`) | Yes‡ | `?period= ?date_from= ?date_to= ?branch= ?warehouse= ...` |
| GET    | `/api/v1/reports/inventory/` (+ `low-stock/out-of-stock/movements/aging/turnover`) | Yes‡ | |
| GET    | `/api/v1/reports/purchases/` (+ `trend/`), `/api/v1/reports/suppliers/` (+ `performance/`) | Yes‡ | |
| GET    | `/api/v1/reports/customers/` (+ `sales/top/segments/{id}/lifetime-value/`) | Yes‡ | |
| GET    | `/api/v1/reports/returns/` (+ `reasons/`), `/api/v1/reports/expenses/` (+ `by-category/trend/`) | Yes‡ | |
| GET    | `/api/v1/reports/financial/{profit-loss,balance-sheet,trial-balance,cash-flow,receivables,payables,tax}/` | Yes‡ | Sensitive — `reports.financial.view` |
| GET    | `/api/v1/reports/payments/` (+ `reconciliation/`), `/api/v1/reports/employees/` | Yes‡ | |
| GET    | `/api/v1/reports/promotions/` (+ `coupons/`), `/api/v1/reports/loyalty/` (+ `tiers/`) | Yes‡ | |
| GET    | `/api/v1/reports/branches/` (+ `compare/`) | Yes‡ | |
| GET    | `/api/v1/notifications/` (+ `{id}/`, `unread-count/`) | self-scoped | `?is_read= ?status= ?severity= ?type= ?entity_type= ?alerts_only= ?date_from= ?date_to=` |
| POST   | `/api/v1/notifications/{id}/read/`, `read-all/`, `{id}/dismiss/`, `{id}/acknowledge/`, `{id}/resolve/` | self-scoped | Aliased at `/api/v1/alerts/{id}/resolve/`, `/api/v1/alerts/{id}/acknowledge/` |
| GET/PATCH | `/api/v1/notifications/preferences/` | self-scoped | Quiet hours, digest opt-in, language |
| PUT    | `/api/v1/notifications/preferences/{notification_type}/` | self-scoped | Per-type channel toggles |
| GET/POST | `/api/v1/notifications/rules/` | `notifications.rule.view` / `.create` | |
| GET/PATCH/DELETE | `/api/v1/notifications/rules/{id}/` | `notifications.rule.update` / `.delete` | See `docs/notifications/` for the full reference |
| GET/POST | `/api/v1/documents/` (+ `{id}/`, `{id}/download/`, `{id}/finalize\|cancel\|archive/`) | `documents.document.*` | `?document_type= ?status= ?entity_type= ?entity_id= ?search= ?date_from= ?date_to=` |
| POST | `/api/v1/documents/generate/` | `documents.document.generate` | Invoice/receipt/PO/credit-note PDFs from existing sales/purchase/return records |
| GET | `/api/v1/documents/storage-usage/` | `documents.document.view` | |
| GET/POST/DELETE | `/api/v1/attachments/` (+ `{id}/`) | entity's own `.view` + `documents.document.upload/.delete` | Supplier/Customer/PurchaseOrder/GoodsReceipt/BusinessProfile — see `docs/documents/` |
| POST | `/api/v1/products/{id}/images/upload/`, `/api/v1/variants/{id}/images/upload/` | `products.media.manage` / `products.variant_media.manage` | Multipart upload alongside the existing `image_url` JSON path |
| GET/PATCH | `/api/v1/settings/{business,sales,purchase,pos,tax,documents,ecommerce}/` | `settings.setting.view` / `.update` | `pos`/`documents` accept `?branch=<id>` for a branch override |
| GET/POST/PATCH/DELETE | `/api/v1/settings/ecommerce/stores/` (+ `{id}/`, `{id}/credentials/`, `{id}/credentials/{cid}/revoke/`) | `settings.store.*` / `settings.store_credential.*` | Connected e-commerce websites + API key rotation |
| GET/PATCH | `/api/v1/settings/numbering/` | `settings.setting.manage` | Per-document-type prefix override (Sales/Purchase/Expense/Return numbering) |
| GET | `/api/v1/settings/currencies/`, `/api/v1/settings/onboarding/` | `settings.setting.view` | |
| GET/PATCH | `/api/v1/settings/preferences/` | self-scoped | Personal theme/language/timezone/table-density — see `docs/settings/` |

`{id}`/`{tid}` are always a `public_id` (UUID) — never an internal
database primary key, which is never exposed, for every independently-
addressable top-level resource. Small records addressed only *nested*
within their owning parent's URL space use a plain integer id instead —
`{mid}` (a membership's own internal id, see
[Roles & Permissions](#roles--permissions-phase-04)), `ProductImage`/
`ProductVariantImage`'s `{image_id}` (Phase 06/07), and now
`{id}` on `/supplier-contacts/` and `/supplier-addresses/` (Phase 09),
`/customer-addresses/` (Phase 11), `.../lines/{line_id}/` /
`.../items/{item_id}/` on Purchase Orders, Sales Orders, POS Carts, and
Sales Returns (Phase 10/12/13/15), `/expense-attachments/{id}/`
(Phase 16), `/accounting/periods/{id}/` and
`.../journals/{id}/lines/{line_id}/` (Phase 17), and now
`/employee-addresses/{id}/`, `/emergency-contacts/{id}/`,
`/employee-documents/{id}/`, and `/employee-compensation/{id}/`
(Phase 18) — the same class of record, never independently sensitive
to enumerate, always reached through an already-tenant-scoped parent
lookup first.
† = also requires the specific tenant/platform authorization
described in [Multi-Tenancy](#multi-tenancy-phase-02) below, not just
being logged in. ‡ = requires both an `X-Tenant-ID` context and the
named RBAC permission in that tenant — see
[Roles & Permissions](#roles--permissions-phase-04). ¹ = authenticated
implicitly by the refresh cookie itself, not a bearer token.

Every endpoint requires authentication by default
(`DEFAULT_PERMISSION_CLASSES = [IsAuthenticated]`) unless it explicitly
opts out, the way the health check and most `/auth/` endpoints do.
Login, registration, token refresh, password reset, and verification
resend are all rate-limited per IP (see
[Authentication](#authentication-phase-03) below).

### Response shape

Single-object success responses (retrieve/create/update) are wrapped by
`common.mixins.SuccessEnvelopeMixin`:

```json
{ "success": true, "message": "", "data": { "id": "...", "name": "..." } }
```

Paginated list responses keep DRF's own shape instead — wrapping it a
second time would only make pagination awkward for frontend clients:

```json
{ "count": 2, "next": null, "previous": null, "results": [ /* ... */ ] }
```

Errors (from the centralized exception handler) are always:

```json
{
  "success": false,
  "message": "Validation failed.",
  "errors": { "field": ["This field is required."] }
}
```

`errors` is omitted when there's nothing field-specific to report. Any
future ViewSet should mix in `SuccessEnvelopeMixin` to keep this
consistent — see `apps/tenants/views.py` for the pattern.

## Multi-Tenancy (Phase 02)

**Architecture: shared PostgreSQL database, shared schema, strict
application-level tenant isolation.** Every business (`Tenant`) is a row,
not a separate database — the boundary is enforced entirely in code, not
by infrastructure. This keeps the platform simple to operate at low/medium
scale while remaining able to evolve toward per-tenant database isolation
later for a large enterprise customer, without a rewrite: nothing about
the tenant-scoping pattern below assumes single-database storage.

**Tenant vs. Membership vs. User.** A `Tenant` is the business/store
itself (name, slug, status, currency, timezone, ...). A `User` is a
platform login, independent of any business. `TenantMembership` is the
join between them, carrying a `role` (`owner`/`member`) and a `status`
(`active`/`invited`/`suspended`/`removed`). A user can belong to multiple
tenants with different roles in each — this is why there is no
`tenant_id` on `User`.

**Tenant context resolution — how a request knows which business it's
acting on.** A client sends `X-Tenant-ID: <tenant public_id>` to say
which business it wants to act as. That header is a *selection*, never
*authorization*: `apps.tenants.context.resolve_tenant_context()` looks up
the tenant and then verifies the authenticated user holds an `ACTIVE`
membership in it before attaching `request.tenant` /
`request.tenant_membership`. A view opts into this by including
`HasTenantContext` in `permission_classes` — it is deliberately not
global middleware; see the docstring in `context.py` for why (in short:
middleware runs before DRF's own authentication classes resolve
`request.user` for anything but session auth, so it would silently break
the day token/JWT auth is added). `GET /api/v1/tenants/current/` is the
concrete, working example every future tenant-scoped endpoint
(products, sales, inventory, ...) should follow.

**Tenant-owned data (future models).** Products, customers, suppliers,
sales, inventory, warehouses, branches, expenses, and similar business
data will all inherit `apps.tenants.models.TenantOwnedModel`, which
supplies the `tenant` FK, `created_at`/`updated_at`, and a
`.for_tenant(tenant)` queryset method — paired with
`apps.tenants.mixins.TenantScopedQuerySetMixin` in a ViewSet, so
`Product.objects.all()` is never what a request actually executes.
**Global data** — Django's own permission/content-type tables, and any
future system-wide configuration or reference data — does *not* inherit
it. `Tenant` and `TenantMembership` themselves don't either: they're the
platform layer that *defines* the tenant boundary, not data owned within
one.

**Uniqueness is tenant-scoped, not global.** Two different tenants may
both use SKU `SHIRT001`; that must be allowed. Future tenant-owned models
should use `UniqueConstraint(fields=["tenant", "<natural key>"], ...)`,
never a bare unique constraint on the natural key alone — see the
docstring on `TenantOwnedModel` for the pattern.

**Super Admin vs. tenant Owner.** A Super Admin (`User.is_superuser`)
manages the platform itself — can see and modify every tenant. A tenant
Owner (`TenantMembership.role == "owner"`) manages one or more
*businesses* they belong to, with no platform-wide authority. Phase 02
does not build a full RBAC system — that's Phase 04 — `owner`/`member` is
deliberately the only role distinction enforced right now.

## Authentication (Phase 03)

**Custom, email-only user model** (`apps.accounts.models.User`) —
`AUTH_USER_MODEL = "accounts.User"`, no `username` field. Email is
normalized to lowercase everywhere a `User` is saved (manager, model
`save()`, so Django Admin can't bypass it either) and is the unique,
case-insensitive login identifier. This had to be decided in Phase 03
specifically because it can't be changed later without a migration
reset — see the Phase 03 report's "architectural decisions" for how the
already-applied Phase 01/02 migrations were safely carried over (no real
user data existed yet, so the reset was low-risk; every FK to the user
model elsewhere in the codebase already used `settings.AUTH_USER_MODEL`
/ `get_user_model()`, never a hardcoded `auth.User`, so nothing else
needed to change).

**Account status vs. tenant membership status — two independent axes.**
`User.status` (`active`/`inactive`/`suspended`) governs whether the
account can authenticate *at all*, platform-wide; it's kept in sync with
Django's own `is_active` flag, which `JWTAuthentication` re-checks on
*every* request — so suspending a user invalidates their already-issued
access token immediately, not just future logins.
`TenantMembership.status` (Phase 02) is a completely separate concern:
whether *this* user can act within *that* business. Never confuse the two.

**JWT via djangorestframework-simplejwt** — a mature, maintained
library, not a hand-rolled implementation. Access tokens are short-lived
(`JWT_ACCESS_TOKEN_LIFETIME_MINUTES`, default 15 min) and stateless;
refresh tokens are longer-lived (`JWT_REFRESH_TOKEN_LIFETIME_DAYS`,
default 7 days) and tracked server-side via simplejwt's
`token_blacklist` app. `ROTATE_REFRESH_TOKENS` + `BLACKLIST_AFTER_ROTATION`
make every refresh token single-use: using one to get a new access token
immediately blacklists it and issues a new one.

**Token transport — the refresh token is never in a JSON response body.**
The access token comes back in the login/refresh response for the
frontend to hold in memory and send as `Authorization: Bearer <token>`.
The refresh token is set as an `HttpOnly`, `SameSite=Lax` cookie (scoped
to `path=/api/v1/auth/`, `Secure` mirroring `SESSION_COOKIE_SECURE`) and
is read from that cookie by `/token/refresh/` and `/logout/` — never
accepted from the request body. This is a deliberate deviation from the
Phase 03 spec's illustrative example response (which showed `"refresh"`
in the body) in favor of the spec's own later, more security-focused
guidance against defaulting long-lived tokens into anything
JavaScript-readable. See `apps/accounts/cookies.py` for the full reasoning.

**Logout / revocation strategy.** `POST /api/v1/auth/logout/` blacklists
the current refresh token (or, with `{"all_devices": true}`, every
outstanding refresh token for that user — the "log out everywhere"
primitive, exposed without any dedicated session-management UI).
Password change and password reset both call the same
`AuthService.revoke_all_sessions()` — a successful password change or
reset always ends every other session, prioritizing security over
convenience. Access tokens themselves are **not** individually
revocable (that would require a per-request server-side check, undoing
most of the point of a stateless JWT) — this is why they're kept
short-lived instead; a stolen access token has, at most, 15 default
minutes of usefulness even if its owning refresh token is later revoked.

**Email verification & password reset tokens** are signed with Django's
own `django.core.signing` (HMAC over `SECRET_KEY`) — not a custom
cryptographic scheme — with independent, configurable expiries
(`AUTH_EMAIL_VERIFICATION_TOKEN_TIMEOUT` default 3 days,
`AUTH_PASSWORD_RESET_TOKEN_TIMEOUT` default 1 hour). Reset tokens embed a
fingerprint of the password hash at issue time, so using one to reset a
password invalidates it immediately — no separate "used tokens" table
needed. See `apps/accounts/tokens.py`.

**Account enumeration.** `/password/forgot/` and `/email/resend/` always
return the same generic response regardless of whether the address
belongs to an account. `/register/` is the one deliberate exception —
telling a signup form "that email is already registered" is normal,
expected UX and not treated as a meaningful enumeration risk on its own.

**Rate limiting** uses DRF's built-in `ScopedRateThrottle` (mature,
already in the dependency tree — no new package) on `register`, `login`,
`token_refresh`, `password_reset`, and `email_verify_resend`, all
configurable via env vars. **Caveat**: throttle counters live in
Django's cache, which defaults to per-process `LocMemCache` — correct
for this single-process dev/test setup, but *not* shared across multiple
production worker processes. Pointing `CACHES` at Redis (already listed
as future infrastructure) once it's provisioned fixes this with no code
changes.

## Roles & Permissions (Phase 04)

**The security chain, enforced in order, every time:** authenticated
user → active tenant membership → active roles on *that* membership →
permissions those roles carry → (for a specific object) that object
belongs to the current tenant. No shortcut skips a link — there is no
"if user.is_owner_anywhere: allow everything".

**Relationship to Phase 02's `TenantMembership.role`.** Phase 02 gave
memberships a minimal `role` field (`owner`/`member`) — just enough to
gate tenant-profile editing. That field is **unchanged** by Phase 04 and
still does exactly that one thing
(`apps.tenants.permissions.IsTenantOwnerOrSuperAdmin`). It is *not* part
of RBAC. Every other authorization decision goes through the new
`Role`/`Permission` system instead, connected to `TenantMembership` via
a many-to-many — added by declaring the M2M on `Role` with
`related_name="roles"`, so `apps/tenants/models/membership.py` needed
**zero changes**. This was a deliberate choice over migrating the old
field's data into the new system — see the Phase 04 report for the
alternative considered and why it was rejected (real rows, no real benefit).

**Permission naming**: `<module>.<resource>.<action>` (e.g.
`products.product.create`), auto-derived and immutable once a
`Permission` row is saved — never independently editable, so it can
never drift from what code actually checks. ~90 permissions are seeded
across ~30 modules (most for future business modules — Phase 04 builds
the engine, not what it protects) via `manage.py seed_rbac`, wired to
run automatically after every `migrate` (a `post_migrate` signal —
see `apps/roles/apps.py`) so the catalog and system roles always exist,
including in the test database, with no separate manual step. Re-running
it is always safe — it only upserts, never duplicates.

**8 system roles** (`tenant IS NULL`, available to every tenant,
immutable via the API): `SUPER_ADMIN`, `STORE_OWNER`, `STORE_MANAGER`,
`INVENTORY_MANAGER`, `SALES_MANAGER`, `CASHIER`, `ACCOUNTANT`,
`EMPLOYEE` — permission sets matching each one's described
responsibilities (e.g. Cashier gets POS/payments/permitted-returns only;
Accountant gets financial records/reports but no user or role
administration). `SUPER_ADMIN` is real (all permissions, for catalog
completeness) but **cannot be assigned through any tenant-scoped API** —
real platform authority stays exactly what Phase 02/03 already
established: `User.is_superuser`, which bypasses RBAC entirely rather
than being granted through it. **Custom roles** (`tenant` set) are a
tenant's own, created via `POST /api/v1/roles/`; a global uniqueness
constraint would be wrong here (two tenants may both want a "Senior
Cashier"), so `Role` uses two *partial* unique constraints instead — one
for system-role codes (`tenant IS NULL`), one for `(tenant, code)` —
because Postgres treats every `NULL` as distinct, so a single
`UniqueConstraint(tenant, code)` would silently allow duplicate system
role codes.

**Effective permissions**: `apps.roles.engine.get_effective_permissions(user, tenant)`
is the one function everything else calls — a DRF permission
(`HasRBACPermission("products.product.create")`, used like
`permission_classes = [IsAuthenticated, HasTenantContext, HasRBACPermission("...")]`),
a view, or a future Celery task can all ask it the same question and get
the same answer. It returns the empty set for no membership, a suspended
membership, an inactive role, or an inaccessible tenant — least privilege,
default deny, computed fresh from the database every call (no caching
yet — see the "Cache preparation" note in the Phase 04 report for how it
was structured so that can be added later without touching any caller).
Holding multiple roles unions their permissions (deduplicated by set
semantics) rather than picking "the highest one" — there is no role
hierarchy in this system by design (Phase 04 spec section 30):
authorization stays auditable as an explicit list, not an inferred rank.

**Anti-escalation rules enforced in `RoleService`** (not just the
permission gate — see the Phase 04 report's security-test section for
the full scenario list): a custom role can never include a
`platform.*` permission; only someone who already holds `STORE_OWNER`
in a tenant can grant or revoke `STORE_OWNER` there (closing the "a
Cashier with ordinary role-assignment rights promotes themselves"
gap); a tenant can never be left with zero active Store Owners; a
system role can't be edited, deactivated, or hard-deleted; a custom
role with active assignments can't be deactivated until they're removed.

**Object-level tenant protection** for anything RBAC-gated is inherited
from Phase 02/03, not reimplemented: `TenantScopedQuerySetMixin` and the
`get_queryset()` pattern used throughout this codebase mean a
foreign-tenant object is never in scope to check a permission against in
the first place — it 404s before authorization is even relevant.

**Frontend contract** (Phase 04 spec section 49): `GET
/api/v1/tenants/current/` (from Phase 02/03) now also returns `roles`
and `permissions` for the current tenant context, so a future frontend
never computes authorization itself — it renders based on what the
backend already decided.

## Business Structure (Phase 05)

```
Tenant (isolation boundary + core identity + lifecycle — Phase 02)
  └── BusinessProfile (registration/tax/address detail, 1:1)
        ├── Branch                    ├── Branch
        │     ├── Warehouse           │     └── Warehouse
        │     └── Warehouse           └── Warehouse (branch=None — central)
```

**Architecture decision (inspected and explained before touching any
model, per the Phase 05 spec's own process):** Phase 02's `Tenant`
already *is* the business/store — it already carries `name`,
`legal_name`, `email`, `phone`, `logo`, `country`, `timezone`,
`currency`, `language`, and lifecycle `status`. A separate `Business`
model duplicating those would reintroduce exactly the confusion Phase 02
resolved. So **`BusinessProfile` is a `OneToOneField` extension of
`Tenant`**, holding only what Tenant doesn't already have — business
type classification, registration/tax numbers, website, description,
and a full postal address. It has no independent `is_active` either:
`Tenant.status` is already the single source of truth for whether the
business is operating.

**`BusinessOwnedModel`** (`apps/businesses/models.py`) is the
Business-level analogue of `apps.tenants.models.TenantOwnedModel` one
level down the hierarchy — `Branch` and `Warehouse` inherit it instead
of `TenantOwnedModel` because `BusinessProfile` is already uniquely 1:1
with `Tenant`; a *second*, independent `tenant` FK directly on
Branch/Warehouse would risk disagreeing with `branch.business.tenant`
for zero benefit. Its `.for_tenant(tenant)` method has the same name/
signature as `TenantOwnedModel`'s for exactly one reason:
`apps.tenants.mixins.TenantScopedQuerySetMixin` calls `.for_tenant(...)`
on whatever queryset a ViewSet declares, and this way it works
*unchanged* for Branch/Warehouse ViewSets too — it just resolves one
join deeper (`business__tenant`) instead of a direct column. (One
consequence: `TenantScopedQuerySetMixin`'s `perform_create()`, which
stamps `tenant=` onto a new object, doesn't apply here — Branch/Warehouse
ViewSets stamp `business=` themselves instead; see their `create()`.)

**Central vs. branch warehouses**: `Warehouse.branch` is nullable —
`NULL` means a central/distribution warehouse serving the whole
business, a real first-class state, not a special case. When `branch`
IS set, `Warehouse.clean()` (and `WarehouseService`, independently, as
defense in depth) rejects it unless `branch.business_id ==
warehouse.business_id` — a warehouse can never silently attach to
another business's branch.

**Codes and defaults**: branch/warehouse `code` is unique per business,
case-insensitively — enforced by a DB-level
`UniqueConstraint(Lower("code"), "business")`, plus an explicit
pre-check in the service for a client-supplied code (Django's
Python-level unique validation doesn't reliably cover expression-based
constraints, so without the explicit check a real duplicate would only
surface as a raw 500 at INSERT time instead of a clean 400 — the DB
constraint remains the actual backstop either way). An
auto-derived code (client didn't supply one) is silently deduplicated
with a numeric suffix instead, since that code was never a promise to
the client. Default branch/warehouse uniqueness is a second partial
`UniqueConstraint` (`is_default=True` per business); `BranchService`/
`WarehouseService` always clear the old default in its own statement
before setting the new one, so the two constraint checks never overlap
mid-transaction. Deactivating the current default clears `is_default`
too (no auto-promotion of a replacement — that's a deliberate human
decision) rather than leaving an inactive-but-still-default row.

**RBAC integration**: new permissions `business.business.{view,create,update}`,
reusing Phase 04's already-seeded `branches.branch.*` /
`warehouses.warehouse.*`. Default grants were tightened per the spec's
more detailed per-role guidance: Store Manager/Cashier/Inventory
Manager/Accountant get *view* access to the structure relevant to their
job (branches, warehouses, or the business profile) but not the create/
update/delete authority to restructure it — that stays with Store Owner,
consistent with "view branches... no business administration" (Cashier),
"no warehouse administration by default" (Accountant), etc.

## Product Catalog (Phase 06)

**One `Product` model, every retail vertical.** Fashion's Color/Size,
Electronics' RAM/Storage, Grocery's Weight/Expiry — none of it is a
column on `Product`. There is no `FashionProduct`, `ElectronicsProduct`,
or `GroceryProduct`, and there never should be; industry-specific
attributes live in `AttributeDefinition` + `ProductAttributeValue`
instead (see below).

**Tenant ownership decision (Phase 06 spec section 5, inspected before
implementation):** `Product`, `Category`, `Brand`, and
`AttributeDefinition` all inherit `apps.tenants.models.TenantOwnedModel`
— a **direct** `tenant` FK — rather than
`apps.businesses.models.BusinessOwnedModel` (the `Branch`/`Warehouse`
pattern from Phase 05). A `BusinessProfile` is optional, deferred
registration paperwork; requiring one to exist before a tenant can list
a single product would add onboarding friction for no real benefit.
Tenant is already the operational boundary Phase 02 established — and
`TenantOwnedModel`'s own original docstring, written back in Phase 02,
used `Product` as its canonical usage example. This is that promise kept,
not a new decision. `Unit` is the one exception: like `Role` (Phase 04),
it supports both system-wide rows (`tenant IS NULL`, seeded once via
`manage.py seed_units`, auto-run on every `migrate`) and a tenant's own
custom units, with the same two-partial-unique-constraint pattern Role
and Branch/Warehouse already established for exactly this NULL-vs-set
scoping problem.

**Attribute foundation, not a full EAV/variant engine.** `AttributeDefinition`
(`data_type`: text/number/boolean/date/choice; CHOICE options are a
validated JSON string list, not a separate table — a handful of options
per attribute doesn't need one) plus `ProductAttributeValue`, which
stores its value in one of four *typed* columns based on the attribute's
data_type rather than one untyped text blob — enough structure for
future filtering/reporting to work against, without building the
variant engine Phase 06 explicitly defers. A product's attribute values
are set as a nested list on create/update (`{"attribute_code": "color",
"value": "Red"}`) and replace the full set each call — simplest,
unambiguous semantics for "these are this product's values now".

**No separate `is_active` on Product.** `status` (`draft`/`active`/
`inactive`/`archived`) is the only lifecycle field — a second,
independently-settable boolean alongside it would just be one more thing
that could disagree with it (the same reasoning Tenant's own `status`
field already established in Phase 02). Status transitions are
explicit and centralized (`ProductService.transition_status`, an
allow-list of valid moves — `archived` is terminal, nothing returns to
`draft` once it's left); general field edits (`PATCH`) can never change
`status` — only the dedicated `activate`/`deactivate` actions and
`DELETE` (which archives) can.

**Cost-price visibility** (`products.product_cost.view`) is a
*separate* permission from `products.product.view`, checked inside
`ProductSerializer.to_representation()` so the exact same serializer
strips `cost_price` for list and retrieve alike — a Cashier sees
`selling_price` but never `cost_price`; an Accountant or Store Owner
sees both.

**Uniqueness and the same explicit-check pattern Phase 05 established.**
SKU, slug, and barcode (when present) are unique per tenant,
case-insensitively, via `UniqueConstraint(Lower(...), "tenant", ...)`.
As in Phase 05, an explicit pre-check lives in the service for anything
the *client* supplies (SKU, barcode, or an explicit slug/code) — Django's
Python-level unique validation doesn't reliably cover expression-based
constraints, so without it a real duplicate surfaces as an unhandled 500
at INSERT time instead of a clean 400. This bug reappeared for barcode
specifically during Phase 06 testing (SKU alone had the guard at first)
and was fixed the same way. Auto-derived values (a slug/code the client
never supplied) still get silently deduplicated with a numeric suffix,
since the service invented that value itself.

**Never trust a client-supplied related id.** `category_id`/`brand_id`/
`unit_id`/`attribute_code` are all resolved server-side and verified to
belong to the current tenant (or be a system `Unit`) before being
attached to a product — a foreign tenant's real id 404s rather than
silently succeeding, in one shared `_resolve()` helper on
`ProductViewSet` rather than duplicated per field.

## Product Variants (Phase 07)

**`ProductVariant` is a sellable child of `Product`, not a second
product type.** A T-shirt product with Black/White × S/M/L becomes one
`Product` plus six `ProductVariant` rows; a product with nothing to
vary (most grocery/simple SKUs) just has zero variants and keeps
selling directly off the parent — both are first-class, permanent
states, not a migration path from one to the other.

**Tenant ownership via `ProductOwnedModel`, not a redundant `tenant`
FK.** `apps/products/models/base.py` adds `ProductOwnedModel`
(`apps.tenants.models.TenantOwnedModel`'s sibling one level deeper,
following the exact precedent `BusinessOwnedModel` set in Phase 05) —
`ProductVariant.for_tenant(tenant)` resolves through `product__tenant`
instead of carrying its own `tenant` column that could disagree with
`variant.product.tenant`. `apps.tenants.mixins.TenantScopedQuerySetMixin`
works unchanged because the method name/signature match.
**Deliberate exception:** the FK `ProductVariant.product` is redeclared
with an explicit `related_name="variants"` rather than the abstract
base's generic `%(class)ss` pattern — the rest of the codebase (this
phase's services, and Phase 06's own `ProductSerializer.has_variants`)
already assumed `product.variants`, and letting the generic name win
would have been a silent, easy-to-miss regression.

**Attribute architecture: two coexisting representations, by design.**
Phase 06 already gave `AttributeDefinition` a free-text `choices` JSON
list, validated but never referentially checked. Phase 07 adds
`AttributeOption` — one row per selectable value, with its own
case-insensitive-unique `code` per attribute
(`UniqueConstraint(Lower("code"), "attribute", ...)`) — because a
variant needs a stable, referenceable option row (for the combination
signature and for future inventory/pricing keyed off a specific
option), not a string re-parsed out of JSON on every request. Rather
than migrate/replace Phase 06's `choices` field (and risk its own
tested validation), the two now coexist: a CHOICE attribute usable for
variants still needs non-empty `choices` (Phase 06's `clean()`,
untouched) *and* needs `AttributeOption` rows created for each of those
values before a variant can reference one. This tradeoff — a small
duplication of "the same list, in two shapes" — is documented in
`apps/products/models/attribute.py`'s module docstring and called out
here as technical debt (see below) rather than silently glossed over.

**Combination uniqueness — a normalized signature, not raw row
comparison.** `services/variant.py:compute_combination_signature()`
takes a set of `(attribute_code, option_code)` pairs, lowercases and
sorts them by attribute code, and joins them into one deterministic
string (`"color:black|size:m"`) — order-of-input-independent, so
`{Size: M, Color: Black}` and `{Color: Black, Size: M}` collide
correctly. Stored on `ProductVariant.combination_signature`, an
internal-only field never serialized in any API response, enforced by
`UniqueConstraint(fields=["product", "combination_signature"])` — the
real backstop — with a service-level pre-check (this project's
recurring explicit-uniqueness-precheck pattern, see Development Rule
22) turning a real duplicate into a clean 400 instead of a raw 500. An
attribute-less "default" variant is a first-class case too: its
signature is `""`, and a product can have at most one of them, enforced
by the exact same constraint.

**"Required attributes" without a new relevance-declaration model.**
The spec describes a product declaring which attributes are relevant,
then requiring every variant to supply them. Rather than add a new
Product↔AttributeDefinition table for that, this implementation derives
the rule from the product's own data: **the first variant created for a
product establishes its attribute dimensions** (e.g. Color+Size); every
later variant of that product must use exactly that same attribute set
(different *option values* are fine — a different *set of attributes*
is not). This gets the same practical guarantee with no new table and
matches how real retail/e-commerce systems behave in practice — a
product's variant axes don't change variant-by-variant. See
`services/variant.py`'s module docstring; documented here as a
deliberate scope simplification, not an oversight.

**SKU and barcode share one namespace across `Product` and
`ProductVariant`.** `apps/products/services/identifiers.py` centralizes
`check_sku_unique_for_tenant`/`check_barcode_unique_for_tenant`, each
checking *both* tables for the tenant — a variant can never claim a SKU
a plain product (or another variant) already has, and vice versa.
Phase 06's `ProductService` was retrofitted to call the same functions
rather than keep its own separate, narrower check.

**Price inheritance, not copying.** `cost_price`/`selling_price`/
`compare_at_price` are all nullable on `ProductVariant`; the read-only
`effective_cost_price`/`effective_selling_price`/
`effective_compare_at_price` properties fall back to the parent
Product's own price whenever the variant's own field is `None`. A
variant only needs its own price when it genuinely differs (e.g. the
256GB storage option costs more) — most variants inherit silently, and
the serializer only ever exposes the `effective_*` values for anything
display/checkout-facing, alongside the raw (possibly-`None`) fields for
editing.

**Cost-price visibility** reuses Phase 06's exact gate —
`products.product_cost.view`, checked inside
`ProductVariantSerializer.to_representation()`, the same permission
code (not a second one) since it's the same underlying sensitivity
regardless of which model the price lives on.

**Media**: `ProductVariantImage` mirrors `ProductImage`'s exact shape
and service pattern (first image becomes primary automatically, only
one primary at a time, atomic promotion) but is entirely independent —
a variant with no images of its own does not fall back to or inherit
the parent product's images; both image sets are simply, separately
queryable, since a variant's real-world photo (e.g. the actual red
shirt) is rarely interchangeable with the product's generic listing photo.

**Status and effective availability.** `ProductVariant.status` follows
the same `draft`/`active`/`inactive`/`archived` lifecycle and
`VALID_STATUS_TRANSITIONS` allow-list Phase 06 established for
`Product` — no parallel boolean. `is_effectively_active` is `True` only
when *both* the variant's own status is `active` *and* its parent
product's status is `active`: deactivating a product cascades to
"effectively unavailable" for every variant without changing any
variant's own stored `status` (so re-activating the product instantly
restores each variant to whatever state it already had — no state is
lost or force-reset).

**Database constraints added this phase**: `AttributeOption` —
`UniqueConstraint(Lower("code"), "attribute")`; `ProductVariant` —
`UniqueConstraint(fields=["product", "combination_signature"])`, plus
the same `UniqueConstraint(Lower("sku"), "tenant")` /
`UniqueConstraint(Lower("barcode"), "tenant")` shape Phase 06 used for
`Product` (through `ProductOwnedModel`'s tenant-resolution);
`ProductVariantAttributeValue` — `UniqueConstraint(fields=["variant",
"attribute"])` (one value per attribute per variant, mirroring the
in-code duplicate-attribute check as defense in depth).

**RBAC**: new permissions `products.variant.{view,create,update,delete,
activate,deactivate}`, `products.attribute_option.{view,create,update,
delete}`, and `products.variant_media.manage` — seeded into the
existing catalog via `seed_rbac`. Store Manager/Inventory Manager get
full variant + attribute-option management; Cashier gets `view` only
(so POS-style flows can read prices/attributes but never restructure
the catalog); Accountant keeps `products.product_cost.view` (already
covers variants, since it's the same permission code).

**Security**: every variant/attribute-option endpoint is reached
through `TenantScopedQuerySetMixin`, so a foreign tenant's variant or
attribute 404s before RBAC is even evaluated — the same
defense-in-depth chain Phase 04–06 established, applied unchanged one
level deeper into `product__tenant`.

## Inventory & Stock Management (Phase 08)

**Core principle**: `WAREHOUSE + SELLABLE ITEM + QUANTITY`, with every
physical (or reserved) change recorded as an immutable ledger row.
Reused unchanged from Phases 05-07: `Warehouse`, `Product`,
`ProductVariant` — this phase adds no new warehouse or catalog concept,
only what quantity of each sellable item exists where.

**`InventoryItem` — the single "sellable unit" abstraction (spec
section 5).** Rather than have `InventoryBalance`, `StockMovement`,
`StockTransferLine`, `StockReservation`, and `StockCountLine` each carry
their own nullable `(product, variant)` pair and their own copy of the
"variant.product == product" consistency check, every one of them
points at one `InventoryItem` instead — `product` alone for a simple
product, `product` + `variant` for one specific variant. Inherits
`apps.products.models.base.ProductOwnedModel` (the same base
`ProductVariant` itself uses), so `.for_tenant()` resolves through
`product__tenant` unchanged. A simple product and each of its variants
get their own `InventoryItem` row automatically, the first time any
stock operation references them — there's no separate "provision
inventory for this product" step.

**`InventoryBalance` — current stock, not history.** One row per
`(warehouse, item)`, holding `on_hand_quantity`, `reserved_quantity`,
`reorder_level`, `reorder_quantity`, and `allow_negative_stock`.
`available_quantity` is a *computed property* (`on_hand - reserved`),
never a stored column (spec section 7) — nothing can make it drift from
that formula because there is nothing to drift. Tenant isolation here is
the one place this project validates ownership across **two independent
chains at once** (spec section 4): `warehouse.business.tenant` and
`item.product.tenant` must agree, checked explicitly in
`get_or_create_balance()` before a balance row can even exist —
`InventoryBalance` deliberately does NOT inherit `TenantOwnedModel`,
`BusinessOwnedModel`, or `ProductOwnedModel`, since none of those single
inheritance chains could express "two paths must agree" on their own.

**`StockMovement` — the immutable ledger (spec sections 8-10).** Every
`OPENING`/`RECEIPT`/`ADJUSTMENT_IN`/`ADJUSTMENT_OUT`/`TRANSFER_IN`/
`TRANSFER_OUT`/`RESERVATION`/`RELEASE` is one row, with a **signed**
`quantity` — the deliberate design choice that makes "current on-hand =
sum of applicable movements" (spec section 10) a literal `SUM()`, never
a `CASE WHEN` reconstruction. `save()` refuses any update once a row has
a primary key, and `delete()` is refused unconditionally, enforced at
the model layer (not just "the service layer never edits one") — the
only way to correct a mistake is a new, compensating movement (spec
section 9). This is the one model in this app that inherits
`TenantOwnedModel` **directly** rather than deriving tenant through a
relation — a deliberate, documented exception (see the model's own
docstring): a high-volume, directly-queried audit ledger is exactly the
case Development Rule 11 doesn't anticipate, and paying for a
`warehouse__business__tenant` join on every ledger query would be real,
avoidable overhead. `StockTransfer` and `StockReservation` make the same
choice for the same reason (both genuinely span relations that don't
individually own them).

**Negative-stock policy (spec section 13)**: `allow_negative_stock` on
`InventoryBalance`, checked in exactly one place —
`services/stock.py:_validate_outgoing()` — at the moment stock is
actually being reduced. A new balance inherits its tenant's
`InventorySettings.default_allow_negative_stock` at creation time only;
changing that tenant-wide default later never silently alters a balance
that was deliberately configured otherwise. A stock count's own
reconciliation adjustment (see below) deliberately bypasses this check
— a physical count is ground truth, not a normal decrease request.

**Quantity precision (spec section 27)** reuses Phase 06's
`Unit.decimal_precision` unchanged: `validators.py:validate_quantity_precision()`
rejects e.g. `1.25` when the item's unit allows 0 decimal places,
comparing against the *normalized* decimal (so `2.00` doesn't
false-reject against a 0-decimal-place unit — trailing zeros aren't real
precision). Silently skipped when the item's product has no `Unit`
assigned at all (Phase 06 made that field optional) — there's no rule to
enforce against a unit that doesn't exist. All quantities are `Decimal`
everywhere in this app; floating-point never appears (spec section 6).

**Stock transfers (spec sections 17-19)**: `DRAFT → APPROVED →
COMPLETED` is the path Phase 08's own endpoints actually exercise;
`IN_TRANSIT` is a real, valid status kept in the schema for the spec's
own recommended 4-state lifecycle and a future dedicated "ship" action,
but nothing here transitions into it — stock only actually moves at
`complete_transfer()`, atomically posting both `TRANSFER_OUT` (source)
and `TRANSFER_IN` (destination) together or not at all, with every
touched balance locked up front **in a fixed order** specifically to
prevent two concurrent transfers between the same two warehouses from
deadlocking against each other.

**Reservations (spec sections 20-22)**: a foundation for a future
Sales/POS/E-commerce phase, not an order itself. Reserving only
increments `reserved_quantity` — `on_hand_quantity` never moves — so
`available_quantity` reflects the commitment without pretending goods
have physically left the warehouse. Release is always tied to a specific
`StockReservation`, never a bare quantity decrement.

**Stock counts (spec sections 23-24)**: `expected_quantity` and
`difference` per line are computed **at finalization time**, from
whatever the balance's `on_hand_quantity` actually is *then* — never
frozen at whenever the line was drafted, since real stock can legitimately
move while a count is still in progress. Finalizing locks the
`StockCount` row itself first (preventing a concurrent duplicate
finalize), then each line's `InventoryBalance` while posting its
adjustment.

**Concurrency & transaction safety (spec sections 11-12, 42)**: every
stock-changing service function is `@transaction.atomic`, and every
balance read that precedes a write uses `select_for_update()` — a
concurrent request for the same `(warehouse, item)` blocks until the
first transaction commits or rolls back, so two simultaneous
over-committing requests can never both succeed (see
`apps/inventory/tests/test_concurrency.py` for a real two-thread test of
this).

**Idempotency (spec section 43)**: `create_opening_stock`/`receive_stock`/
`adjust_stock` all accept an optional `idempotency_key`; a retried
request with the same key returns the original movement rather than
posting a second one, checked before any balance mutation.

**RBAC (spec section 29)**: the spec's own suggested permission names
(e.g. `inventory.stock.transfer.approve`, `inventory.stock.count.view`,
`inventory.stock.settings.manage`) don't fit this project's strict
`<module>.<resource>.<action>` convention (`Permission.code` is always
exactly 3 segments — Development Rule 18's immutability guarantee
depends on that shape never changing). Reshaped into their own resource
groups instead, same capabilities: `inventory.stock.*` (view/open/
receive/adjust/reserve/release/export), `inventory.transfer.*`
(view/create/approve/complete/cancel), `inventory.count.*`
(view/create/finalize), `inventory.settings.manage`. Store Manager gets
day-to-day stock/transfer/count access (not settings — that stays
Owner/Inventory-Manager-level, consistent with "view but don't
restructure"); Inventory Manager gets all of it, including settings,
since inventory configuration genuinely is their job.

**Security**: identical defense-in-depth chain to every prior phase —
`TenantScopedQuerySetMixin` means a foreign tenant's warehouse, product,
or variant 404s before RBAC is even evaluated, and every client-supplied
id (`warehouse_id`, `product_id`, `variant_id`) is resolved AND
ownership-verified server-side in one shared place
(`apps/inventory/views/resolvers.py`) rather than trusted directly. No
inventory serializer in this app ever accepts `on_hand_quantity` or
`reserved_quantity` from a client (spec section 41) — every quantity
change happens exclusively through the service layer.

## Suppliers & Supplier Management (Phase 09)

```text
Tenant
  ├── Products
  └── Suppliers
        ├── Supplier
        │     ├── SupplierContact (many, one active primary)
        │     └── SupplierAddress (many, one active primary)
        └── SupplierProduct — "Supplier X supplies this Product/Variant"
              ├── supplier_sku / supplier_barcode (never overwrite the ERP's own)
              ├── unit_cost + currency (RBAC-gated)
              ├── minimum_order_quantity / order_multiple / lead_time_days
              └── is_preferred (SKU-specific, never supplier-wide)
```

**Tenant ownership decision (spec section 25, inspected before
implementation):** the spec's own suggested `Supplier` field list
includes a `business` FK alongside `tenant`. Rejected, for the exact
reason Phase 06 rejected it for `Product`/`Category`/`Brand`/
`AttributeDefinition` (see `apps/products/services/product.py`'s module
docstring): `BusinessProfile` is optional, deferred registration
paperwork, never a prerequisite for a tenant to have a supplier list.
`Supplier` inherits `apps.tenants.models.TenantOwnedModel` directly,
exactly like `Product` — no `business` field.

**`SupplierProduct` vs. `apps.inventory.models.InventoryItem` — a
reuse considered and rejected.** Phase 08 already built exactly this
"one sellable unit, simple product OR variant" abstraction.
Reusing it here would avoid a third copy of the "variant.product ==
product" check, and was seriously considered. Rejected because
`InventoryItem` lives in `apps.inventory`, and recording "Supplier X
can supply this SKU" has nothing to do with warehouses or stock levels
— a tenant must be able to build a supplier catalog with zero inventory
tracking configured. Depending on `apps.inventory` here would create a
cross-module dependency running the wrong direction from the spec's own
final-architecture diagram (section 56, Suppliers and Inventory as
independent siblings under Tenant), and would silently provision a
real inventory-tracking row as a side effect of pure vendor bookkeeping.
`SupplierProduct` references `Product`/`ProductVariant` directly
instead, with its own consistency check — the same direct-reference
pattern `ProductVariantAttributeValue` (Phase 07) already uses.
`SupplierProduct` inherits `TenantOwnedModel` directly too (not derived
through `supplier` or `product` alone) — the same shape `StockTransfer`/
`StockReservation` (Phase 08) are in, since it genuinely spans two
independent relations and Development Rule 31 applies here exactly the
same way.

**Two different "preferred", not a spec inconsistency to silently
resolve one way.** `Supplier.is_preferred` means "we generally like
working with this vendor overall" — informational, and a tenant may
mark as many suppliers preferred as it likes.
`SupplierProduct.is_preferred` is the real, exclusive, SKU-specific
concept spec section 22 describes in detail: "T-Shirt Black M prefers
Supplier A; T-Shirt White M prefers Supplier B" — enforced by an atomic
clear-then-set service call (`set_preferred_supplier()`, the same
Warehouse/Branch default-switching pattern from Phase 05) plus a
partial `UniqueConstraint` backstop, scoped independently per product
(no variant) and per variant, never per supplier as a whole.

**Supplier identity**: `name` is never unique — two tenants (or even
the same tenant, in principle) may both have an "ABC Trading". `code`
is unique per tenant, case-insensitively (`UniqueConstraint(Lower("code"),
"tenant")`), auto-generated sequentially (`SUP-0001`, `SUP-0002`, ...)
when the client doesn't supply one, and rejected outright (never
silently deduplicated) when it does and collides — the same explicit-
client-code-vs-auto-derived-code split Branch/Warehouse/Product
established (Development Rule 22).

**Contacts and addresses** both follow the identical atomic
primary-promotion pattern: clearing the old primary happens in its own
UPDATE statement before the new one is set, so the partial
`UniqueConstraint(condition=Q(is_primary=True, is_active=True))` is
never evaluated against two primary rows at once. Deactivating the
current primary clears the flag (no auto-promotion of a replacement —
a deliberate human decision, same as Branch/Warehouse's own default-
clearing). Billing and shipping addresses are never assumed to be the
same (spec section 10) — `SupplierAddress.address_type` distinguishes
head office/billing/shipping/warehouse/other, while "primary" itself is
one simple, type-independent flag (spec section 11).

**Supplier SKU/barcode never touch the ERP's own.**
`SupplierProduct.supplier_sku`/`supplier_barcode` are the vendor's own
reference strings, stored and returned as-is — `Product.sku`/
`ProductVariant.sku` (the ERP's internal master identifier) are never
read from or written by anything in this app.

**Cost is nullable, and NULL means something different than it does on
`ProductVariant`.** `SupplierProduct.unit_cost` can be `None` — "this
supplier can supply this item, no price has been quoted yet" — a
literal absence of information, never a fallback-to-something-else
signal the way `ProductVariant`'s own nullable price fields mean
"inherit the parent's price" (Phase 07). `effective_currency` still
resolves sensibly even when cost itself is unset: `SupplierProduct.currency`
→ `Supplier.currency` → `Tenant.currency`.

**MOQ, order multiple, and lead time (spec sections 19-21, 41-42)**:
both quantity fields are `Decimal`, validated `> 0` when supplied (`NULL`
passes a Postgres `CHECK` automatically — three-valued logic means a
`NULL` comparison is `UNKNOWN`, never `FALSE`, so "greater than zero
when supplied" needs no extra `OR IS NULL` clause) and checked against
the product's `Unit.decimal_precision` via the same
`common.validators.validate_quantity_precision()` Phase 08 uses for
stock quantities — promoted out of `apps.inventory` into `common` the
moment a second app needed the identical rule (see that module's own
docstring). `lead_time_days` is a plain non-negative integer. Phase 09
stores and validates these; no purchasing-quantity math is implemented
against them yet, deliberately (spec section 41).

**Cost data security (spec section 32)**: `SupplierProductSerializer.to_representation()`
strips `unit_cost`/`currency`/`effective_currency` unless the caller
holds `suppliers.product_cost.view` — the identical pattern
`ProductSerializer` established for `products.product_cost.view` in
Phase 06, applied to a second, independently-gatable cost field. A
Cashier (no `suppliers.*` permission at all in the seeded catalog) is
denied before cost visibility is even reached; a role with
`suppliers.product.view` but not the cost permission sees the
relationship with those three fields silently absent, list and retrieve
alike, including through the nested `/products/{id}/suppliers/` and
`/variants/{id}/suppliers/` lookups.

**RBAC naming**: the spec's own suggested `suppliers.product.preferred`
fits this project's exactly-3-segment `<module>.<resource>.<action>`
convention directly (a new `PREFERRED` `PermissionAction`); `suppliers.export`
does not (2 segments) and maps to `suppliers.supplier.export` instead,
the same `products.product.export` precedent from Phase 06.

**Security**: identical defense-in-depth chain to every prior phase.
`SupplierViewSet`/`SupplierProductViewSet` reach their querysets through
`TenantScopedQuerySetMixin`; `SupplierContactViewSet`/`SupplierAddressViewSet`
aren't `*OwnedModel`s (no direct `tenant` field — they're reached
through their owning `Supplier`) so they scope explicitly via
`supplier__tenant=request.tenant` instead. Every client-supplied id
(`supplier_id`, `product_id`, `variant_id`) is resolved AND ownership-
verified server-side in one shared place (`apps/suppliers/views/resolvers.py`),
never trusted directly — linking a tenant's own supplier to a foreign
tenant's product (or vice versa) 404s before it can ever reach
`SupplierProductService`.

## Purchasing (Phase 10)

```text
Supplier
   ↓
SupplierProduct (Phase 09 — supplier_sku, unit_cost, MOQ, order_multiple, lead_time)
   ↓
PurchaseOrder ── SNAPSHOTS the commercial data above onto each line at creation time
   ↓
PurchaseOrderLine
   ↓
GoodsReceipt ── DRAFT (no inventory effect) → POSTED (the one moment inventory changes)
   ↓
GoodsReceiptLine
   ↓
apps.inventory.services.receive_stock()   ← Phase 08, reused verbatim, never duplicated
   ↓
InventoryBalance + StockMovement
```

**The one rule this whole app exists to enforce (spec section 3):** a
`PurchaseOrder` is a commercial commitment ("we ordered this"), never
inventory itself; a `GoodsReceipt` becoming `POSTED` is the only event,
anywhere in this app, that calls Phase 08's `receive_stock()`. Every
other PO/receipt state change — create, submit, approve, send, cancel,
close, or even creating a `DRAFT` receipt — touches zero inventory rows.
`services/goods_receipts.py:post_goods_receipt()` is the single call
site; grep the app and there is no other.

**Tenant ownership**: `PurchaseOrder`/`GoodsReceipt` both inherit
`apps.tenants.models.TenantOwnedModel` directly, with no `business` FK
— the same rejection Phase 06 (`Product`) and Phase 09 (`Supplier`)
already made, for the same reason (`BusinessProfile` is optional,
deferred paperwork). Both models also genuinely span two independent,
already-tenant-scoped relations at once (`PurchaseOrder`: `supplier` +
`warehouse`; `GoodsReceipt`: `purchase_order` + `warehouse`, since a
receipt's warehouse may deliberately differ from the PO's own for a
split/redirected delivery) — the identical shape `StockTransfer`/
`StockReservation` (Phase 08) and `SupplierProduct` (Phase 09) are in.
`tenant` is validated against every relation explicitly in the service
layer, never assumed from one FK alone (Development Rule 31).

**PO numbering (spec sections 5, 22) — a genuinely new utility.** No
document-numbering mechanism existed anywhere in Phases 01-09,
so `apps/purchasing/models/numbering.py`'s `DocumentSequence` (one row
per `tenant` + `document_type` + `period_key`, e.g. the calendar year)
is new infrastructure, not a reuse. `services/numbering.py`'s
`next_document_number()` is deliberately NOT `count() + 1` (concurrent
requests reading the same count before either inserts would collide) —
it locks the counter row with `select_for_update()` inside its own
`transaction.atomic()`, so a concurrent second caller genuinely waits
for the first to commit before it can even read the number, tested
directly in `tests/test_concurrency.py` with 5 real threads racing to
create a PO simultaneously. `DocumentSequence` was kept in
`apps.purchasing` rather than promoted to `common/` (unlike Phase 09's
`validate_quantity_precision`) because `common` is a plain Python
package, not a registered Django app with its own migrations — turning
it into one just to host a single model would be exactly the kind of
architecture change Phase 10's own instructions warn against absent a
second real consumer today. The table is generic (`document_type` is a
free string) so a future phase needing its own sequence can reuse it
directly.

**Commercial data is SNAPSHOTTED, never live-referenced (spec section
11).** `PurchaseOrderLine.supplier_sku`/`unit_cost` are copied from
`SupplierProduct` at the moment the line is created; if the
`SupplierProduct`'s price later changes from $10 to $12, every
already-created line keeps reading $10 — verified directly in
`test_purchase_order_lines.py::test_supplier_product_snapshot`. A line
may also be created WITHOUT a `SupplierProduct` at all (spec section
10: "preferably", not "always") — an ad-hoc `unit_cost` is then
required directly.

**MOQ / order multiple enforcement (spec sections 12-13, 40-41)**: unlike
Phase 09, which only validates that `SupplierProduct.minimum_order_quantity`/
`order_multiple` are themselves positive, Purchasing adds the actual
consumer of those fields — `validate_order_quantity()` checks a
PROPOSED PO line quantity against them (`quantity >= MOQ`,
`quantity % order_multiple == 0`, using `Decimal.__mod__` — never
`float` — so `24 % 12 == 0` is exact). Absent on the `SupplierProduct`
means no restriction at all, never a silent default.

**Money calculation order (spec section 16), documented once, in
`services/calculations.py`:**

```text
line_subtotal = quantity × unit_cost
line_total    = line_subtotal − line.discount_amount + line.tax_amount

po.subtotal     = Σ line_total                     (every line's own final amount)
po.total_amount = po.subtotal − po.discount_amount + po.tax_amount
                   + po.shipping_amount + po.other_charges
```

Line-level `discount_amount`/`tax_amount` are per-SKU adjustments already
folded into `line_total`; the PO header's own four charge fields are
separate, order-wide adjustments applied exactly once on top of the sum
of already-adjusted line totals — never a second pass over the same
figures. Both `PurchaseOrder` and `PurchaseOrderLine` totals are STORED
columns, not computed properties (unlike, say,
`InventoryBalance.available_quantity`) — recalculated by
`calculate_purchase_order_totals()`/`calculate_line_totals()` after
every line or header-charge change, kept queryable for future reporting
per spec section 61, and never independently client-writable.

**PO lifecycle — two different state-transition mechanisms, on
purpose.** `services/purchase_orders.py`'s `VALID_PO_TRANSITIONS`
governs only the five USER-driven actions (submit/approve/send/cancel/
close); `PARTIALLY_RECEIVED` and `RECEIVED` are deliberately absent as
reachable VALUES in that table — nothing ever transitions into them
through it. They exist only as a side effect of
`services/goods_receipts.py:_refresh_receiving_status()`, called
exclusively from inside `post_goods_receipt()`, computed purely from
`Σ line.received_quantity` vs. `Σ line.quantity`. Cancellation is
rejected once ANY quantity has been received (spec section 7 — allowed
only from `DRAFT`/`SUBMITTED`/`APPROVED`/`SENT`); closing is **always**
an explicit, separate action from `RECEIVED` only, never automatic,
even when a PO becomes fully received (spec section 33's "do not
automatically close" extended, deliberately, to the fully-received case
too — a human decision, the same philosophy as every other terminal
transition in this project).

**Editability (spec section 32)**: PO lines and commercial header
fields (`warehouse`, dates, `supplier_reference`, `currency`, the four
charge fields) are only mutable while `DRAFT`; `notes`/`internal_notes`
remain editable through `SUBMITTED`/`APPROVED`/`SENT` too (never on a
`CANCELLED`/`CLOSED` PO) — notes are never "commercial commitment"
data. Reassigning `supplier` isn't exposed as an update field at all:
existing lines' `supplier_product` FKs would silently point at the
wrong vendor's relationship.

**Receiving (spec sections 24-30)**: `remaining_quantity` is always
computed (`quantity - received_quantity`), never stored independently.
Over-receiving is checked TWICE — once at `create_goods_receipt()` (a
fast, friendly rejection) and again, authoritatively, inside
`post_goods_receipt()` after locking every touched `PurchaseOrderLine`
with `select_for_update()` — the create-time check alone can't prevent
two DRAFT receipts, each individually valid, from jointly over-
committing before either posts; only the lock-protected check at POST
time is the real guard (proven with two real threads in
`tests/test_concurrency.py`). PO lines touched by one receipt are
locked in sorted-by-pk order, mirroring Phase 08's `complete_transfer()`
deadlock-avoidance discipline for its two warehouse balances.

**Receipt cancellation — a deliberate, documented non-feature (spec
section 31).** A `POSTED` `GoodsReceipt` can never be cancelled in
Phase 10. Phase 08's `StockMovement` rows are immutable by design
(`save()` on an existing row raises); safely reversing a posted receipt
would need either editing that immutable history (forbidden outright)
or a real compensating-movement/return-to-supplier workflow this phase
deliberately does not build — exactly the spec's own explicit fallback
instruction ("keep POSTED non-cancellable... do not invent unsafe
reversal logic"). A correction today is a manual Phase 08 stock
adjustment referencing the receipt. Flagged below as a Phase 11
candidate.

**Idempotency (spec sections 28-29)**: two independent mechanisms, for
two different retry scenarios. (1) Retrying the CREATE call: an
optional client-supplied `idempotency_key` on `GoodsReceipt`, unique per
tenant when given — `create_goods_receipt()` checks for an existing row
with that key before doing anything else and returns it unchanged on a
repeat. (2) Retrying the POST call: no key needed — `GoodsReceipt.status`
only ever moves `DRAFT` → `POSTED` once, so a retried
`.../post/` call 400s immediately (`test_repost_via_retried_post_call_does_not_double_inventory`).
`post_goods_receipt()` also passes its own derived idempotency key
(`f"goods_receipt:{receipt.public_id}:{po_line.pk}"`) into each
`receive_stock()` call, a defense-in-depth third layer at the Phase 08
boundary itself.

**Cost data security (spec section 52)**: a dedicated
`purchasing.purchase_order_cost.view` permission (mirroring
`products.product_cost.view` / `suppliers.product_cost.view` exactly)
gates `unit_cost`/`discount_amount`/`tax_amount`/`line_subtotal`/
`line_total` on every line and `currency`/`subtotal`/`discount_amount`/
`tax_amount`/`shipping_amount`/`other_charges`/`total_amount`/
`internal_notes` at the PO header — stripped in
`PurchaseOrderSerializer`/`PurchaseOrderLineSerializer.to_representation()`
for any caller lacking it, list and detail alike. A Cashier (no
`purchasing.*` permission at all in the seeded catalog) is denied before
cost visibility is even reached.

**RBAC naming**: most of the spec's suggested permission names
(`purchasing.purchase_order.submit`, `.approve`, `.send`, `.close`;
`purchasing.receipt.post`) fit this project's exactly-3-segment
`<module>.<resource>.<action>` convention directly — three new
`PermissionAction` values (`SUBMIT`/`SEND`/`POST`) were added for them.
`purchasing.export` (2 segments) doesn't fit and maps to
`purchasing.purchase_order.export` instead, the same reshaping Phase 06/
08/09 already established. The Phase 04 placeholders
(`purchasing.purchase_order.{view,create,update,approve,cancel}`) are
kept and extended with `DELETE`/`SUBMIT`/`SEND`/`CLOSE`/`EXPORT`, never
renamed (Development Rule 18).

**Security**: identical defense-in-depth chain to every prior phase.
Both ViewSets reach their querysets through `TenantScopedQuerySetMixin`;
every client-supplied id (`supplier_id`, `warehouse_id`, `product_id`,
`variant_id`, `supplier_product_id`, `purchase_order_line_id`) is
resolved AND ownership-verified server-side in one shared place
(`apps/purchasing/views/resolvers.py`), never trusted directly —
referencing another tenant's supplier, warehouse, product, or PO line
404s before it can ever reach a service function.

## Customer Management (Phase 11)

```text
Tenant
  ├── Customer Groups (Regular/VIP/Wholesale/... — never hard-coded)
  └── Customers                                    ← the selling-side counterpart to Supplier (Phase 09)
        ├── INDIVIDUAL (first/middle/last name) or BUSINESS (company_name) — one generic model
        ├── customer_number — server-generated (CUS-2026-000001), reuses Phase 10's numbering utility
        ├── CustomerAddress (many; one primary PER address_type — billing ≠ shipping)
        └── sensitive-PII bundle (dob/tax_number/registration_number/notes) — RBAC-gated
```

**`Customer` is not `User` (spec section 3).** No FK to
`apps.accounts.User` at all — a walk-in customer has no login
credentials and never needs any. A future e-commerce phase can add a
genuinely optional link without touching this model.

**Tenant ownership**: `Customer`/`CustomerGroup` both inherit
`apps.tenants.models.TenantOwnedModel` directly, matching every other
tenant-level master-data model in this project — no `business` FK,
same rejection Product/Supplier/PurchaseOrder already made.

**Customer numbering reuses Phase 10, doesn't duplicate it.**
`services/customers.py` calls
`apps.purchasing.services.numbering.next_document_number()` — the same
`select_for_update()`-locked `DocumentSequence` counter PO/GR numbers
already use (`document_type="customer"`), rather than building a
second copy. Customers (Phase 11) depending on a Phase 10 service
follows this project's existing "later phase depends on an earlier
phase's service" pattern throughout (`apps.purchasing` itself already
depends on `apps.suppliers`/`apps.inventory`/`apps.products`/
`apps.warehouses` the same way) — not a new or backward direction.
`customer_number` has NO client-override path at all (spec section 6 is
stricter than Supplier's own `code`, which does allow one).

**ARCHIVED is reversible here — a deliberate exception to this
project's own established convention.** Every prior phase's lifecycle
field (`Product.status`, `Supplier.status`, `PurchaseOrderStatus`) makes
ARCHIVED terminal. Phase 11 spec section 49 explicitly and unusually
lists `ARCHIVED → ACTIVE` among its recommended transitions ("Whether
archived customers can be reactivated should be explicitly defined" —
and then explicitly defines it: yes). `services/customers.py`'s
`VALID_STATUS_TRANSITIONS` honors that literal, closed list exactly:
`INACTIVE`/`SUSPENDED` only return to `ACTIVE` directly (never straight
to `ARCHIVED` or to each other) — a spec-mandated simplification, not
an oversight.

**Two distinct read shapes — list vs. detail — a genuine exception to
this project's usual "one serializer, gate a field via
`to_representation()`" convention** (Phase 06's `ProductSerializer` on).
Spec section 35 explicitly wants list responses leaner than detail ONE,
independent of permission — no prior phase's spec drew this particular
line. `CustomerListSerializer` never includes `date_of_birth`/
`tax_number`/`registration_number`/`notes`/addresses, for ANY caller;
`CustomerSerializer` (retrieve/create/update) is the fuller shape, and
ADDITIONALLY gates that same sensitive-PII bundle behind
`customers.notes.view` in `to_representation()` — the
`products.product_cost.view` pattern, applied to a bundle of fields
instead of one. Addresses are never nested on either shape (spec
section 35: "full addresses... should not automatically be included
everywhere") — always fetched via `/customers/{id}/addresses/` instead.

**Notes are also write-protected, not just read-protected.** A PATCH
payload containing `notes` is rejected with 403
(`customers.notes.update` required) even for a caller who otherwise
holds `customers.customer.update` — checked explicitly in
`CustomerViewSet.partial_update()` before calling `update_customer()`,
since a plain serializer field can't express "this field needs a
DIFFERENT permission than the rest of the payload."

**RBAC naming**: `customers.notes` gates a single sensitive-PII FIELD
BUNDLE (the field literally named `notes`, plus `date_of_birth`/
`tax_number`/`registration_number` bundled alongside it — see
`CustomerSerializer`'s own docstring for why), not an independently
addressable resource — so only `VIEW`/`UPDATE` were actually seeded and
wired; the spec's own suggested `customers.notes.create`/`.delete` were
deliberately NOT seeded, since they would gate nothing real (a
`notes` field always exists, possibly empty — there's nothing to
independently "create" or "delete"). A genuine new `SUSPEND`
`PermissionAction` was added, unlike Phase 09's `Supplier.suspend`
action (which reuses `suppliers.supplier.archive` — a fine
simplification there since that spec never named a distinct suspend
permission; this spec does, so it gets one).

**Address primary rule — deliberately DIFFERENT from Phase 09's
`SupplierAddress`.** One primary ACTIVE address PER `address_type`, not
one primary address globally: spec section 14 explicitly recommends
this ("Primary Billing and Primary Shipping... preferable for future
e-commerce compatibility") far more directly than Phase 09's spec did,
and a customer routinely needs a different billing vs. shipping address
at once, unlike a supplier's single office address. A documented,
spec-directed departure from precedent, not an inconsistency —
`set_primary_address()` clears siblings sharing the SAME
`(customer, address_type)` only.

**Duplicate detection is advisory only (spec sections 20-21, 57)** —
`find_possible_duplicate_customers()` returns POSSIBLE matches and never
blocks creation or merges anything; `merge_customers()` is deliberately
NOT implemented — this module exists so a future phase can build one
against real match candidates without inventing the matching logic from
scratch. Phone matching happens in PYTHON, not SQL: `phone`/`mobile_phone` are
stored exactly as given (spec section 9 — never reformatted in the
database), so `normalize_phone()` (strip everything but digits and a
leading `+`) is applied to a bounded, tenant-scoped candidate set and
compared in application code, then unioned with the cheap, exact SQL
matches (email/company_name/name). `normalize_phone()` does NOT
reconcile a missing vs. present country code — that needs a real
phone-number library (`phonenumbers`), not present in
`requirements/base.txt`; adding one for a single field was judged a
bigger call than this phase warrants, documented in `validators.py`'s
own docstring.

**Security**: identical defense-in-depth chain to every prior phase.
`CustomerViewSet`/`CustomerGroupViewSet` reach their querysets through
`TenantScopedQuerySetMixin`; `CustomerAddressViewSet` isn't a
`*OwnedModel` (no direct `tenant` field — reached through its owning
`Customer`) so it scopes explicitly via `customer__tenant=request.tenant`
instead, the same shape `SupplierAddressViewSet` uses. Every
client-supplied id (`customer_group_id`) is resolved AND
ownership-verified server-side (`apps/customers/views/resolvers.py`) —
assigning a foreign tenant's group 404s before it can ever reach
`create_customer()`/`update_customer()`.

## Sales & Sales Orders (Phase 12)

```text
Customer (optional — spec section 7: anonymous/walk-in supported)
   +
Product / Variant  →  Phase 07 effective selling price
   +
Warehouse / Branch
   ↓
SalesOrder ── SNAPSHOTS customer + product + price onto each line at creation time
   ↓
SalesOrderLine
   ↓
SalesFulfillment ── DRAFT (no inventory effect) → POSTED (the one moment inventory changes)
   ↓
SalesFulfillmentLine
   ↓
apps.inventory.services.sell_stock()  +  apps.inventory.services.release_reservation()
   ↓
InventoryBalance (on_hand ↓, reserved ↓) + StockMovement (SALE + RELEASE)
```

**The one rule this whole app exists to enforce (spec section 3):** a
`SalesOrder` is a commercial document, never inventory itself.
`services/fulfillment.py:post_sales_fulfillment()` is the ONLY call
site, anywhere in this app, that changes inventory — every other
SalesOrder/fulfillment operation (create, confirm, cancel, close, even
creating a DRAFT fulfillment) touches zero inventory rows.

**Two Phase 08 extensions, not a duplicated inventory engine.** Phase
12 needed two things Phase 08 didn't have yet, and added them to
`apps.inventory` itself rather than reimplementing anything in `apps.sales`:
1. **`StockMovementType.SALE`** + **`sell_stock()`** (`apps/inventory/services/stock.py`)
   — a normal, expected stock decrease. Never `ADJUSTMENT_OUT`, which
   means "correction"; a completed sale is a routine business event,
   the sell-side mirror of `RECEIPT`.
2. **Partial reservation release** — `release_reservation()` gained an
   optional `quantity` argument (backward compatible; every existing
   Phase 08/10 caller that omits it still releases in full). A new
   `StockReservation.released_quantity` field tracks how much of the
   ORIGINAL `quantity` has been released so far — `quantity` itself is
   NEVER mutated after creation (its `> 0` CHECK constraint must always
   hold); `remaining_quantity` is the derived, always-correct figure.
   This exists because Sales reserves a line's FULL quantity once, at
   confirm time, but may fulfill it across several partial fulfillments
   — each fulfillment releases only the portion it just sold.

**Confirming RESERVES STOCK, unconditionally (spec sections 27-29).**
Every line's full ordered quantity is reserved via `reserve_stock()` the
moment an order is confirmed — never optional, never deferred to
fulfillment time. If any line has insufficient available stock, the
WHOLE confirm fails atomically (nothing is reserved) — an order is
either fully backed by real, committed stock the instant it becomes
`CONFIRMED`, or it stays `DRAFT`. Each reservation is tagged
`reference_type="sales_order_line", reference_id=str(line.pk)` — Phase
08's own generic reference mechanism — so fulfillment/cancellation look
it back up without a new FK anywhere.

**Fulfillment posts TWO movements per line, atomically: RELEASE + SALE.**
`post_sales_fulfillment()` looks up the line's active reservation,
calls `sell_stock()` (on-hand decreases) AND `release_reservation(...,
quantity=<fulfilled amount>)` (reserved decreases by the same amount) —
together, in one transaction, per Phase 12 spec section 29's
"Release consumed reservation → Inventory decreases" pairing. Over-
fulfillment is checked TWICE, the identical two-layer discipline Phase
10 established for over-receiving: once at `create_sales_fulfillment()`
(fast, friendly) and again, authoritatively, inside
`post_sales_fulfillment()` after locking every touched `SalesOrderLine`
with `select_for_update()`.

**Two different state-transition mechanisms, on purpose** (Development
Rule 38, first written for Purchasing, applies identically here):
`services/sales_orders.py`'s `VALID_SO_TRANSITIONS` governs only the
three USER-driven actions (confirm/cancel/close); `PARTIALLY_FULFILLED`/
`FULFILLED` are deliberately absent as reachable VALUES — they exist
only as a side effect of `services/fulfillment.py:_refresh_fulfillment_status()`,
called exclusively from `post_sales_fulfillment()`. Cancellation is
rejected once ANY quantity has been fulfilled (spec section 37 — allowed
only from `DRAFT`/`CONFIRMED`/`PROCESSING`); closing is always an
explicit action from `FULFILLED` only, never automatic.

**Customer/product snapshots (spec sections 8-9, 13-14, 58).**
`SalesOrder.customer_name_snapshot`/`customer_email_snapshot`/
`customer_phone_snapshot`/`billing_address_snapshot`/
`shipping_address_snapshot` are captured ONCE, at order creation, from
whatever the Customer's records say at that moment — verified directly
in `test_sales_order.py::test_customer_change_after_order_does_not_affect_snapshot`.
The two address snapshots hold only the same public fields
`CustomerAddressSerializer` (Phase 11) would return — never the
customer's internal notes, which have no home on a commercial document
anyway. `SalesOrderLine.sku_snapshot`/`barcode_snapshot`/
`product_name_snapshot`/`list_price`/`unit_price` are the identical
pattern, one level down.

**Price override (spec sections 18, 20) — `list_price` vs. `unit_price`,
not the spec's literal `original_price`/`final_price` names**, to fit
this project's established snapshot-field naming convention.
`list_price` is always what `services/pricing.py:get_effective_selling_price()`
computed (Phase 07's `effective_selling_price`/`Product.selling_price`
— wrapped, never reimplemented); `unit_price` is what the customer was
actually charged. Whether the CALLER may set `unit_price` different
from `list_price` at all is checked in the VIEW
(`sales.order.override_price` — Development Rule 42, the same
field-level write-permission-can't-live-in-a-serializer pattern
Phase 11's `customers.notes.update` gate established), never in the
service; the service only requires a non-blank `price_override_reason`
once an override has already been let through.

**Customer status policy (spec section 44, a deliberately documented
choice)**: a NEW order cannot be created for a `SUSPENDED` or `ARCHIVED`
customer — spec section 44 names only those two explicitly.
`INACTIVE` customers are NOT blocked. Anonymous (`customer=None`)
orders are always allowed regardless of any customer's status, by
definition.

**RBAC naming**: `sales.order.confirm`/`.fulfill`/`.close`/
`.override_price` and `sales.fulfillment.post` fit this project's
exactly-3-segment convention directly — three new `PermissionAction`
values (`CONFIRM`/`FULFILL`/`OVERRIDE_PRICE`) were added for them
(`POST` already existed from Phase 10). A dedicated
`sales.order_cost.view` mirrors `purchasing.purchase_order_cost.view`
exactly (spec section 46: "do not expose inventory cost through sales
APIs") — gating `list_price`/`unit_price`/discount/tax/totals
specifically, independent of general order visibility. The Phase 04
placeholder (`sales.order.{view,create,update,cancel}`) is kept and
extended, never renamed.

**Security**: identical defense-in-depth chain to every prior phase.
Both ViewSets reach their querysets through `TenantScopedQuerySetMixin`;
every client-supplied id (`customer_id`, `warehouse_id`, `branch_id`,
`product_id`, `variant_id`, `sales_order_line_id`) is resolved AND
ownership-verified server-side in one shared place
(`apps/sales/views/resolvers.py`) — referencing another tenant's
customer, warehouse, branch, product, or order line 404s before it can
ever reach a service function.

## Point of Sale (Phase 13)

```text
POSRegister (physical counter — branch + warehouse, both required)
   ↓
POSSession (one cashier's shift — opening_cash, one OPEN session per register)
   ↓
POSCart + POSCartItem (temporary, pre-checkout working state)
   ↓
checkout_pos_cart()
   ↓
create_sales_order() → confirm_sales_order() → create_sales_fulfillment() → post_sales_fulfillment()
   ↓                        ↓                         ↓                          ↓
  (Phase 12)          reserves stock            (Phase 12)              Phase 08 sell_stock()
                        (Phase 08)                                    + release_reservation()
```

**POS is an operational layer over Sales, never a second sales
engine (spec's own central architecture rule).** `services/checkout.py:checkout_pos_cart()`
is pure orchestration — it calls Phase 12's `create_sales_order()`,
`confirm_sales_order()`, `create_sales_fulfillment()`, and
`post_sales_fulfillment()` in exactly that order, and nothing in
`apps.pos` computes a price, a discount, a tax, a total, or touches
`InventoryBalance`/`StockMovement` directly. There is no `POSOrder`,
`POSOrderLine`, or duplicate reservation model — a completed POS sale
**is** a `SalesOrder`, full stop.

**A POS checkout auto-fulfills immediately and in full** — the one
POS-specific business decision this phase makes. A general `SalesOrder`
may sit `CONFIRMED` for a while before shipping; walking up to a
register and paying means walking out with the goods right now, so
`checkout_pos_cart()` runs create → confirm → fulfill → post as one
atomic sequence, never leaving a POS sale merely `CONFIRMED`.

**No separate `HeldCart` model (a deliberate simplification of the
spec's own suggested section 25 model).** Holding a cart is a STATUS
TRANSITION on `POSCart` itself (`DRAFT` → `HELD` → `DRAFT` again on
resume) — the ONE lifecycle field in this entire project that
legitimately goes both ways, because "resuming" genuinely means "make
it active again," not a one-way progression every other status field in
this codebase follows. The spec's own suggested `HeldCart` fields
(`cart_reference`, `customer`, `status`, `notes`, `created_by`) are
already fully covered by `POSCart` + its own fields; a second table
would just describe the same row under a different name.

**Two Phase 04 permission-catalog placeholders reinterpreted with
hindsight, not renamed.** `pos.register.open`/`pos.register.close`
were seeded before any POS module existed and, in hindsight, almost
certainly meant "open/close a SESSION" (a shift) rather than CRUD on
register hardware. Phase 13 keeps both codes untouched (Development
Rule 18) but introduces the correctly-scoped split going forward:
`pos.register.*` now means physical-device CRUD (with a genuinely new
`DEACTIVATE` `PermissionAction` — spec section 32 wants a distinct
counterpart to `ACTIVATE`, unlike every prior phase's DELETE-as-
deactivate convention), and the new `pos.session.{view,open,close}`
means shift lifecycle.

**Price override reuses `sales.order.override_price` verbatim — no
`pos.override_price`.** Spec section 20 explicitly instructs this
reuse; a POS cart item's `unit_price_override` is checked against the
exact same Phase 12 permission a Sales Order line's `unit_price`
override is, in the view, before `add_cart_item()`/`update_cart_item()`
ever runs (Development Rule 42's field-level write-permission pattern,
now applied a third time: Customer notes, Sales price override, POS
price override). A non-zero `discount_amount`, by contrast, needs the
new `pos.discount.apply` — a routine, cashier-level authority, distinct
from the exceptional, manager-level price override.

**Idempotency needs no new mechanism beyond what Phase 10/12 already
established.** `POSCart` has an optional `idempotency_key` (checked at
CREATION, identical to `GoodsReceipt`/`SalesFulfillment`) for the
"client never saw the first response" case; `checkout_pos_cart()`
itself needs no separate key at all — it locks the cart with
`select_for_update()` and checks its one-way `DRAFT → COMPLETED`
transition, so a retried checkout on the same cart either blocks behind
the first request's transaction and then cleanly rejects, or genuinely
runs once. No cart is ever checked out twice.

**Expected cash was a documented approximation, refined in Phase 14.**
`calculate_expected_cash()` = `opening_cash + cash_sales + CASH_IN −
CASH_OUT`. Phase 13 approximated `cash_sales` as the full total of
every `POSCart` completed with `tender_type == CASH` (no per-tender
AMOUNT tracking yet, a split-tender sale wasn't representable) — a
stated scope limit, not silently glossed over. **Phase 14 replaces this
approximation** with the sum of real, successful, cash-method
`PaymentTransaction`s (minus successful cash refunds) via
`apps.payments.selectors.cash_payment_transactions_for_session()`; see
[Payments](#payments-phase-14) below.

**Two Phase 08 services get their new PRODUCT LOOKUP consumer, but zero
new inventory-mutating logic.** `services/product_lookup.py` reads
`InventoryBalance` directly (never `get_or_create_balance()`, which
would create a row as a side effect of a mere search) and treats a
missing balance as zero stock — a barcode scan must never mutate
anything. Cost fields are never selected at all, not stripped by a
permission check, matching how `apps.sales`'s own serializers already
keep `cost_price` out of every POS-reachable response.

**Security**: identical defense-in-depth chain to every prior phase.
Every ViewSet reaches its queryset through `TenantScopedQuerySetMixin`;
every client-supplied id (`branch_id`, `warehouse_id`, `register_id`,
`session_id`, `customer_id`, `product_id`, `variant_id`) is resolved AND
ownership-verified server-side in one shared place
(`apps/pos/views/resolvers.py`) — referencing another tenant's
register, session, or cart 404s before it can ever reach a service
function; opening a session locks the REGISTER row first so two
concurrent "open" requests for the same register can never both win.

## Payments (Phase 14)

```text
Payment (1:1 with SalesOrder — amount_due, amount_paid, amount_refunded, status)
   ↓
PaymentTransaction (every attempt/movement — PAYMENT or REFUND, never a separate Refund model)
   ↓
CASH / no-provider method → settles directly     |     provider-required method → PaymentProviderAdapter
                                                          (MockPaymentProviderAdapter — the only implementation)
```

**`Payment` vs `PaymentTransaction` — an aggregate and its ledger, not
two ledgers.** `Payment` is a 1:1 aggregate per `SalesOrder`, created
lazily the first time a payment is initiated (`get_or_create_payment()`)
— an order can exist, even be fulfilled, with no payment attempt yet;
Payment and Fulfillment are deliberately independent state machines.
`PaymentTransaction` is every individual money movement against that
aggregate, PAYMENT or REFUND, and `status` on both is exclusively
system-computed (`_refresh_payment_aggregate()`), never directly
settable through the API — the same two-mechanism pattern as
`SalesOrder`/`SalesFulfillment` (Development Rule 38).

**No separate `Refund` model.** A refund is a `PaymentTransaction` with
`transaction_type=REFUND` and `refund_of` pointing at the original
PAYMENT transaction — identical numbering (`REF-2026-000001` vs
`TXN-2026-000001`), validation, and immutability machinery as a normal
payment, and "how much has been refunded" is an aggregate over the same
table (`calculate_refundable_amount()`), not a second table to keep in
sync (Development Rule 50).

**Immutable-once-decided, not immutable-from-creation — a different
shape from `StockMovement` (Rule 30).** `PaymentTransaction.save()`
allows exactly ONE PENDING → terminal transition (SUCCESS/FAILED/
CANCELLED); once terminal, any further status, amount, or currency
change raises `ApplicationError`. `delete()` still refuses
unconditionally, like every other ledger row in this project. This
"settle once, then freeze" shape reflects that a transaction genuinely
starts provisional and must be decided exactly once — `StockMovement`
and `CashMovement`, by contrast, are correct/complete the instant
they're written and never have a provisional state at all.

**Overpayment is rejected outright, not allowed (spec's own explicit
preference).** `create_payment_transaction()` locks the `Payment` row,
computes `remaining = amount_due − amount_paid`, and refuses a PAYMENT
transaction whose amount exceeds it — this is also the concurrency
guard: two simultaneous payment attempts against the same remaining
balance serialize instead of racing (see Concurrency below).
`PaymentStatus.OVERPAID` stays defined for schema completeness but is
unreachable through current logic, the same "defined but unreachable"
pattern as `SalesOrderStatus.PROCESSING`/`TransferStatus.IN_TRANSIT`.

**Cash tendered/change is computed server-side, only for CASH
PAYMENTs.** `amount_tendered` defaults to `amount` when omitted;
supplying less than `amount` is rejected; `change_amount =
amount_tendered − amount` is stored on the transaction itself, never
recomputed client-side.

**`PaymentMethod` mirrors `Unit`'s (Phase 06) exact system/tenant-custom
split** — `tenant IS NULL` means one of the 5 seeded system methods
(CASH, CARD, BANK_TRANSFER, DIGITAL_WALLET, OTHER — immutable via the
API, `update_payment_method()`/`deactivate_payment_method()` both
reject `is_system=true`); `tenant` set means a tenant's own custom
method (real provider/brand names like "eSewa"/"Khalti" belong HERE,
never hard-coded into `PaymentMethodType`). Two partial unique
constraints on `Lower(code)` handle NULL-tenant correctly, the same
technique `Unit` established.

**`PaymentProvider.configuration_reference` is a reference, never a
secret.** It exists purely so a future real integration knows WHERE to
look up an actual credential (an external secrets-manager key, an env
var name) — nothing in this app ever reads it as a credential itself.
`provider_type` is a free-text string, deliberately not an enum:
providers are open-ended and tenant-configurable by design.

**`PaymentProviderAdapter` — a clean interface with exactly one, always-
succeeding mock implementation.** `initiate_payment`/`verify_payment`/
`capture_payment`/`cancel_payment`/`refund_payment`/
`verify_webhook_signature` are the 6 methods any future real gateway
integration (Stripe, Khalti, ...) implements; `MockPaymentProviderAdapter`
is the only one that exists today, and it always succeeds synchronously
— safe to call from inside the caller's own `transaction.atomic()`
block specifically because there is no real network call anywhere in
this phase. `verify_webhook_signature()` deliberately returns `False`,
never `True` — a mock has no real secret to check a signature against,
and silently succeeding would let a future real webhook view be
copy-pasted without ever implementing genuine verification (Development
Rule 49). `POST /api/v1/payments/webhooks/{provider_code}/` is
correspondingly unauthenticated (a real gateway has no ERPFORNEPAL JWT)
and, in Phase 14, can only ever reject — it is the correctly-shaped
scaffold a real integration's signature check fills in, not a working
webhook yet.

**Refund approval is gated on `payments.refund.approve`, not
`.create`.** Settling money back to a customer is the sensitive step,
so `PaymentViewSet.refund` — a single call that creates AND
immediately settles the refund transaction against the mock's
synchronous provider — requires the stronger permission. Cashiers get
`payments.payment.create`/`.process` but no `payments.refund.*`
permission at all (spec's explicit requirement); Sales Managers,
Store Managers, and Accountants can approve/settle a refund.
`payments.refund.create`/`.process` stay defined and granted in the
RBAC catalog for a future two-step (request-then-separately-approve)
workflow — e.g. a Phase 15 return-triggered refund request — without
being wired to their own endpoint yet, the same "defined for schema
completeness, reachable via a future phase" pattern as
`PaymentStatus.OVERPAID` above.

**POS checkout now creates and settles a real `Payment` (Phase 14 spec
section 27) — one more orchestration step over an already-complete
lower layer (Development Rule 46), never a reimplementation.**
`checkout_pos_cart(cart, actor, tenders=None)` gained one new, optional
parameter. When `tenders` is omitted, EVERY Phase 13-era caller keeps
working unchanged: checkout infers a single full-amount tender from the
cart's own pre-existing `tender_type` label
(`apps.payments.resolvers.resolve_payment_method_for_tender_type()`)
and settles it — Phase 13's old "no amount tracking" label becomes a
real, settled `PaymentTransaction`. `tenders` also accepts an explicit
list of `{payment_method, amount, amount_tendered?, provider?}` dicts
for genuine split-tender sales. Payment and Fulfillment stay
independent state machines — a `Payment` that doesn't fully settle does
NOT roll back the fulfillment already posted; the caller sees exactly
how much was paid via `sales_order.payment` and can collect the
remainder through `PaymentViewSet.process` afterwards.

**Concurrency**: two simultaneous `process_payment()` calls against the
same `Payment`'s remaining balance serialize on the row lock taken in
`create_payment_transaction()` — one succeeds, the other cleanly sees
an updated (lower or zero) `remaining` and is rejected, never both
succeeding and overpaying (mirrors the exact `select_for_update()`
pattern Phase 08's stock reservations and Phase 13's session-opening
already established).

**Security**: identical defense-in-depth chain to every prior phase.
Every ViewSet reaches its queryset through `TenantScopedQuerySetMixin`
(`PaymentMethod`, being tenant-nullable like `Unit`, filters `tenant IS
NULL OR tenant = current` directly instead); every client-supplied id
(`sales_order_id`, `payment_method_id`, `provider_id`, `transaction_id`)
is resolved AND ownership-verified server-side in
`apps/payments/resolvers.py` — referencing another tenant's sales order
or payment 404s before it can ever reach a service function.

## Returns & Refunds (Phase 15)

```text
SalesReturn (header — DRAFT -> REQUESTED -> APPROVED -> RECEIVED -> COMPLETED
                                    \\            \\
                                     -> REJECTED    -> CANCELLED)
   ↓
SalesReturnLine (references the original, already-frozen SalesOrderLine;
                 refund_amount computed proportionally from its line_total)
   ↓                                                    ↓
receive_return()                                complete_return()
   ↓                                                    ↓
apps.inventory.services.return_stock()          apps.payments.services.create_refund()
(restockable lines only, RETURN_IN movement)     + process_refund() (Phase 14, reused directly)
```

**Return ≠ Refund — kept as two separate concepts throughout, per the
spec's own central rule.** `SalesReturn`/`SalesReturnLine` own the
RETURN workflow only (requesting, approving, receiving physical goods
back, rejecting, cancelling); the actual money movement is a
`PaymentTransaction(transaction_type=REFUND)` created via Phase 14's
own `create_refund()`/`process_refund()` at `complete_return()` — the
ONE place this module ever touches money. No `ReturnPayment`, no
`ReturnInventory`, no duplicate refund or stock-movement ledger; the
spec's own explicit "do not create" list is honored exactly.

**A strictly linear, fully user-driven 7-state lifecycle — no
system-computed carve-out needed (Development Rule 38's other branch).**
Unlike `SalesOrder`'s PARTIALLY_FULFILLED/FULFILLED (reachable only via
fulfillment posting), every `ReturnStatus` transition here — submit,
approve, reject, receive, complete, cancel — is a genuine staff/system
decision, so one plain `VALID_RETURN_TRANSITIONS` dict is the complete
picture. Once `RECEIVED`, physical stock has already moved back —
cancelling stops being reachable; only `COMPLETED` remains.

**Quantity claiming mirrors `StockReservation`'s reserve/release shape
(spec's own concurrency requirement).** `add_return_line()` locks the
target `SalesOrderLine` and checks `quantity <=
remaining_returnable_quantity` (`fulfilled_quantity − returned_quantity`
— never the ORDERED quantity, since undelivered stock was never in the
customer's hands to return) before incrementing
`SalesOrderLine.returned_quantity` immediately, not deferred to
`RECEIVED` — two concurrent returns claiming the same line's last unit
serialize instead of racing. Rejecting or cancelling a return (before
`RECEIVED`) releases that same claim back. `returned_quantity` is a new
field on `SalesOrderLine` (Development Rule 44's backward-compatible
extension — every existing Phase 12/13/14 caller that never references
it is unaffected, default 0), with the same `CHECK (returned_quantity
<= fulfilled_quantity)` defense-in-depth Phase 12 already applies to
`fulfilled_quantity <= quantity`.

**`ReturnReason` mirrors `PaymentMethod`/`Unit`'s exact system/
tenant-custom split** — 6 seeded system reasons (Damaged, Wrong Item,
Defective, Size/Fit Issue, No Longer Needed, Other), immutable via the
API, plus any tenant-specific reason a business wants to add. No
separate `ReturnInspection` model — a line's `condition_notes` free-text
field covers inspection-at-receipt without a table only ever used
1:1 with its own return line (spec: "not unless required").

**`RETURN_IN` is a new, dedicated `StockMovementType` (Development Rule
44) — never reuses `RECEIPT`.** A customer return and a supplier
receipt increase `on_hand_quantity` identically, but they're different
business events for reporting/analytics, so `apps.inventory.services.
return_stock()` posts its own movement type, called from
`receive_return()` once per RESTOCKABLE line only — a damaged/defective
line (`is_restockable=False`) is still refunded in full but never added
back to sellable stock.

**Refund value is computed from the HISTORICAL `SalesOrderLine.line_total`
snapshot, proportional to the returned quantity — never the product's
current price (spec's own explicit requirement).**
`calculate_return_line_refund_amount()` takes `line_total × (returned_
quantity / ordered_quantity)`, reusing the line's own already-computed
discount/tax-inclusive total rather than re-deriving a separate
discount/tax breakdown. `SalesReturnLine` references `SalesOrderLine`
directly instead of re-snapshotting price/discount/tax onto itself —
this does NOT violate Development Rule 37 ("copy a live, mutable
master-data value in at creation time"): `SalesOrderLine`'s own
commercial fields are already frozen the moment its `SalesOrder` leaves
`DRAFT`, and a return can only be raised against an already-fulfilled
(hence long past `DRAFT`) line, so reading it here is reading an
already-immutable historical document, not live master data.

**Completing a return greedily consumes each of the original sale's
successful PAYMENT transactions' own remaining refundable amounts, in
order, until the return amount is fully covered** — correctly handling
a split-tender original sale (Phase 14) without inventing any new
model. If the sales order's payment history can't cover the full
return amount, `complete_return()` raises rather than silently issuing
a partial refund.

**Security**: identical defense-in-depth chain to every prior phase.
`SalesReturnViewSet` reaches its queryset through
`TenantScopedQuerySetMixin`; every client-supplied id (`sales_order_id`,
`sales_order_line_id`, `warehouse_id`, `reason_id`) is resolved AND
ownership-verified server-side in `apps/returns/resolvers.py`.
`payments.refund.approve`-style separation applies here too — Cashier
gets `returns.return.create`/`.submit` but never `.approve`/`.receive`/
`.complete`, consistent with Phase 14's Cashier-can-request-but-not-
approve-money-movement pattern.

## Expenses (Phase 16)

```text
ExpenseCategory (tenant taxonomy, optional parent hierarchy)     ExpensePayee (generic — landlord, utility, gov't, employee, ...)
        \\                                                              /
         \\                                                            /
                              Expense (business/branch/warehouse, DRAFT -> SUBMITTED -> APPROVED -> PAID
                                                                              \\              \\
                                                                               -> REJECTED      -> CANCELLED,
                                                                          REJECTED -> SUBMITTED resubmission allowed)
                                       |                        |
                              ExpenseAttachment          payment_method (Phase 14's own PaymentMethod, reused directly)

RecurringExpenseTemplate --generate--> Expense (always DRAFT, never auto-PAID)
```

**Expenses are NOT accounting — a hard boundary, not a soft guideline.**
No General Ledger, Chart of Accounts, journal entries, double-entry
bookkeeping, Accounts Payable/Receivable, or tax engine exist anywhere
in this module, and none were added. `Expense` simply records that the
business spent money; a future Accounting phase is the one that would
ever turn it into a journal entry — nothing here anticipates that by
adding `debit_account`/`credit_account`/`journal_entry` fields ahead of
time (spec's own explicit instruction).

**`business` is a required FK here — the ONE deliberate exception to
this project's usual "no `business` FK" rule (Development Rule 53;
established piecemeal for Product/Supplier/PurchaseOrder/SalesOrder/
Payment/SalesReturn, each in their own module docstring, before being
codified as a rule here).** Every one of those documents rejects a
mandatory `business` FK because a `BusinessProfile` is optional,
deferred registration paperwork. Expense
is different: the spec's own business/branch/warehouse consistency
rules ("branch.business must equal expense.business") are meaningless
without a real `business` column, and `Branch`/`Warehouse` are already
`BusinessOwnedModel` themselves — you cannot even reference one without
a `BusinessProfile` already existing. `Expense`/`RecurringExpenseTemplate`
therefore inherit `apps.businesses.models.BusinessOwnedModel` directly,
the same single-owner shape `Branch`/`Warehouse` are already in — never
chosen by the client (`resolve_business(tenant)` auto-resolves it,
exactly like every POS resolver already does, since a tenant has at
most one `BusinessProfile` today).

**No duplicate payment system (spec's own central rule).**
`Expense.payment_method` is a direct FK to Phase 14's own
`payments.PaymentMethod` — CASH/CARD/BANK_TRANSFER/DIGITAL_WALLET/OTHER,
system + tenant-custom, reused verbatim, never a second enum.
`payment_reference` is a plain business/reference string (a bank
reference, a cheque number) — explicitly NOT a `PaymentTransaction`;
nothing here ever stores a card number, CVV, or payment secret. There
is no `ExpensePayment`/`ExpenseTransaction`/`ExpenseGateway` — an
expense's payment fields describe HOW/with-what-reference it was paid,
never a second money-movement ledger alongside Phase 14's own.

**`ExpensePayee` vs `Expense.supplier` — two separate, optional FKs,
never one collapsed into the other.** A rent payment to a landlord, a
government tax office, or an employee reimbursement has no home in
`apps.suppliers.Supplier` (a product-SOURCING vendor relationship);
`ExpensePayee` is the generic superset every expense payee can use.
`Expense.supplier` exists purely for the one case a payee already has a
full `Supplier` record — both fields coexist, and neither forces the
other.

**No system-seeded `ExpenseCategory` rows (a deliberate scope decision,
unlike `PaymentMethod`/`ReturnReason`).** The spec's own worked examples
(Rent, Electricity, Advertising, ...) are explicitly "examples only",
and its central rule — "DO NOT hard-code fashion, grocery,
electronics... into the core architecture" — argues against shipping
an opinionated universal default set. Every category is tenant-created,
`TenantOwnedModel` directly (mirroring `Customer`/`Supplier`'s own
"no `BusinessProfile` prerequisite" reasoning). Circular parent
relationships are rejected by walking the proposed parent's own
ancestor chain in `services/categories.py` before saving.

**Attachments are URL-referenced, not uploaded through this app —
consistent with this project's ONLY existing precedent
(`apps.products.models.ProductImage`, Phase 06), not a one-off
S3/Cloudinary integration invented for this phase alone.** This project
has no real file-upload/object-storage architecture anywhere yet — that
remains explicitly deferred to "a future dedicated media-handling
phase" (Phase 06's own words). `ExpenseAttachment.file_url` is a URL
the client already uploaded to; `file_name`/`file_type`/`file_size` are
client-supplied metadata, still validated server-side (an allowlisted
extension/MIME type — images and PDFs only, a 10&nbsp;MB ceiling) even
though the remote bytes themselves can't be inspected here.

**No dedicated Employee model — `employee` is `apps.accounts.User`.**
`employees.employee` remains only a Phase 04 RBAC catalog placeholder
for a future HR module; nothing in this project has a real Employee
model yet. `Expense.employee` reuses the same actor reference every
other phase already uses for `created_by`/`approved_by`/etc. —
sufficient for a reimbursement/travel-expense scenario without
inventing a placeholder model or any payroll concept.

**Self-approval is a real, separately-grantable permission, never a
hard-coded role check (spec section 24).** `approve_expense()` refuses
when the approver is also the expense's own creator/submitter, UNLESS
that approver separately holds `expenses.expense.approve_own` — checked
in the service layer via `apps.roles.engine.has_permission()`, not by
name-checking a role. Store Manager gets the ordinary `.approve` (can
approve OTHERS' expenses) but not `.approve_own`; Accountant/Store
Owner get both, as the senior financial roles.

**No scheduling engine — checked first, since this project has no
Celery/task-queue configured anywhere.** `generate_expense_from_template()`
generates exactly one `Expense` for a template's current
`next_run_date`, then advances the schedule, both inside one
`select_for_update()`-locked transaction — two concurrent calls
serialize (one generates-and-advances, the other then correctly targets
the NEXT period, never a duplicate of the same one). `manage.py
generate_recurring_expenses` is the plain, schedule-agnostic command a
future cron/Celery-beat setup would invoke; Phase 16 does not invent
one. Generated expenses are always fresh `DRAFT` rows — never
auto-marked `PAID` — and reuse `create_expense()`'s own idempotency-key
mechanism (`recurring-{template_id}-{run_date}`), not a second one.

**Financial-field immutability applies uniformly from `SUBMITTED`
onward, not only from `PAID`.** The spec's own section 22 only strictly
requires protecting `subtotal`/`currency`/`category`/`payee`/
`payment_method`/`payment_reference`/`expense_date` once `PAID`; this
project applies that same restriction starting at `SUBMITTED` instead
(section 13's own "editing should be restricted" for `SUBMITTED`,
simpler than tracking two different lines) — mirroring `SalesOrder`'s
identical "only notes can change once locked" convention exactly.
`notes`/`internal_notes` stay editable at any status.

**Security**: identical defense-in-depth chain to every prior phase.
`ExpenseViewSet`/`ExpenseCategoryViewSet`/`ExpensePayeeViewSet`/
`RecurringExpenseTemplateViewSet` all reach their querysets through
`TenantScopedQuerySetMixin`; every client-supplied id (`category_id`,
`payee_id`, `supplier_id`, `branch_id`, `warehouse_id`, `employee_id`,
`payment_method_id`) is resolved AND ownership-verified server-side in
`apps/expenses/resolvers.py` — referencing another tenant's category or
a mismatched branch/warehouse pair is rejected before
`create_expense()`/`update_expense()` ever runs.

## Accounting & Finance (Phase 17)

```text
Chart of Accounts (Account, hierarchical)          FiscalYear -> AccountingPeriod (auto-generated monthly)
                    \\                                       /
                     JournalEntry (DRAFT -> POSTED -> REVERSED) -> JournalEntryLine (Dr/Cr, dimensions)
                                          ↑
                    AccountingAccountMapping (mapping_type -> Account, never a hard-coded code)
                                          ↑
      Sales (SalesFulfillment) / Payments (PaymentTransaction) / Expenses / Purchasing (GoodsReceipt) /
      Returns (SalesReturn) — each posts automatically via a Django signal, never a code change to its own app
                                          ↓
        General Ledger / Trial Balance / Profit & Loss / Balance Sheet — query services over JournalEntryLine,
                                    never a duplicated ledger table
```

**Real double-entry bookkeeping, not a simplified income-minus-expense
system (spec's own central, non-negotiable rule).** Every `JournalEntryLine`
has either a debit or a credit, never both, never neither (a DB `CHECK`
constraint, not just service validation); `post_journal_entry()` refuses
unless `SUM(debit) == SUM(credit)` for the whole entry, Decimal-exact.
Every automated test in `apps/accounting/tests/` that posts a journal
asserts this equality directly — never merely hoped for.

**`Account`/`FiscalYear`/`JournalEntry` inherit `BusinessOwnedModel`
directly — the same Development Rule 53 exception `Expense` (Phase 16)
already established**, and for the identical reason: a Chart of
Accounts, a fiscal calendar, and a journal all need a real `business`
column, and `Branch`/`Warehouse` (used as journal-line dimensions) are
already `BusinessOwnedModel` themselves. `AccountingAccountMapping` is
the one exception-to-the-exception — plain `TenantOwnedModel`, since a
tenant has exactly one `BusinessProfile` today, making "one mapping per
tenant" and "one mapping per business" equivalent, and the simpler of
the two is preferred.

**Normal balance is derived, never client-set (spec section 7).**
`create_account()` always computes `normal_balance` from `account_type`
(ASSET/EXPENSE → DEBIT, LIABILITY/EQUITY/REVENUE → CREDIT) and silently
discards any client-supplied value — the same "the server decides,
never the request body" discipline this project applies to every other
computed/derived field (`SalesOrder.total_amount`, `Expense.total_amount`,
...).

**Header vs. posting accounts (spec section 8).** `allow_posting=False`
marks an organizational account ("1000 Assets") that groups its
children but can never itself receive a `JournalEntryLine` —
`add_journal_line()`/`post_journal_entry()` both re-check this, and
demoting a posting account that already has journal history back to a
header account is rejected outright (`update_account()`).

**Periods are auto-generated with their fiscal year — there is no
`.create` action for `AccountingPeriod` at all**, matching spec section
35's own suggested permission list (`{view, open, close}`, no
`.create`). `create_fiscal_year()` splits `[start_date, end_date]` into
consecutive calendar-month periods using `common.utilities.dates.add_months()`
— promoted there the moment this app needed the EXACT month-math
`apps.expenses`'s own Phase 16 recurring-schedule already implemented
(Development Rule 33) — correctly handling a non-calendar fiscal year
(spec: "Do not assume every business uses January-December") and a
final partial month.

**`JournalEntryStatus.REVERSED` does NOT mean "excluded from the
ledger" — a subtlety spec section 28 explicitly asks be clearly defined.**
A reversal is a brand-new, immediately-posted `JournalEntry` with every
line's debit/credit swapped (`reverse_journal_entry()`); the ORIGINAL's
own lines are never touched, only its `status` flips to `REVERSED` for
traceability. General Ledger / Trial Balance / Profit & Loss / Balance
Sheet all count BOTH a `REVERSED` original's lines AND its reversal's
own `POSTED` lines — excluding the original while keeping its reversal
would asymmetrically corrupt the ledger (the reversal's own effect would
show with nothing left to cancel it out); excluding both would hide
that a transaction and its correction both genuinely happened. Only
`DRAFT` is ever excluded from reporting. `JournalEntry.reverses` is a
`OneToOneField` — "cannot reverse twice" (spec section 16) is a database
constraint, not just a service check. If the original's own period has
since closed, the reversal posts into whatever period IS currently open
instead (spec: "follow a controlled reversal policy rather than
modifying history") — the original's historical period assignment is
never rewritten.

**No hard-coded account codes anywhere (spec section 19's own central
rule) — every automatic posting service resolves its accounts through
`AccountingAccountMapping` via `get_mapped_account()`.** A tenant
configures once which real `Account` plays each role (`CASH`, `BANK`,
`ACCOUNTS_RECEIVABLE`, `SALES_REVENUE`, `COGS`, `INVENTORY`,
`ACCOUNTS_PAYABLE`, `SALES_RETURNS`, ...); nothing in `services/posting.py`
ever references a code like `"4000"` directly, so two tenants can use
completely different Charts of Accounts numbering without any code
change.

**Automatic posting is wired via Django signals, not by editing
Phases 08-16's own files at all (a deliberate, low-risk integration
choice).** `apps/accounting/signals.py` listens to `post_save` on
`PaymentTransaction`, `Expense`, `SalesFulfillment`, `SalesReturn`, and
`GoodsReceipt` — five receivers covering all six required source types
(one `PaymentTransaction` receiver dispatches on its own
`transaction_type` to cover both PAYMENT and REFUND). Nothing in
`apps.sales`/`apps.payments`/`apps.purchasing`/`apps.expenses`/
`apps.returns` changes to know accounting exists — this app is purely
ADDITIVE. Every receiver fires unconditionally on every save (rather
than trying to detect "did status just change") because the posting
functions are themselves idempotent — see below — making that simple
approach entirely safe. A misconfigured tenant (no mappings set up yet)
logs a warning and moves on rather than crashing the operational
request that triggered it.

**Idempotency via source reference, not a separate key (spec sections
17, 41).** `(business, source_type, source_id)` is unique on
`JournalEntry` whenever `source_id` is set; every `post_*_to_accounting()`
function checks for an existing entry with that triple FIRST and
returns it unchanged on a repeat call. Calling any of them twice for
the same source object — or the signal firing twice for the same save —
is always a safe no-op, verified directly in `tests/test_posting.py`
for all six source types.

**COGS is best-effort and optional — a documented, bounded scope
decision (spec section 20's own explicit escape hatch).**
`Product.cost_price` (Phase 06) is a LIVE, current field, not a
per-sale historical snapshot, and this phase implements no FIFO/LIFO/
weighted-average valuation engine (explicitly out of scope, spec
section 51) — using it directly at posting time is a simple "current
recorded cost × quantity" treatment. If the `COGS`/`INVENTORY` mappings
aren't configured, or a line's cost basis is zero, the COGS/Inventory
half of a sale or return posting is silently omitted; the revenue/AR
side still posts correctly on its own either way.

**One shared clearing account for both cash and credit sales — a
deliberate simplification.** Every sale debits `ACCOUNTS_RECEIVABLE`
and every payment credits it back down, whether the sale was an
immediate POS cash sale or a genuine invoiced credit sale; a cash
sale's own payment (posted moments later via the same signal cascade)
brings that customer's AR straight back to zero. `post_return_to_accounting()`
(Dr Sales Returns / Cr AR) and `post_refund_to_accounting()`
(Dr AR / Cr Cash-or-Bank) are similarly two independently-triggered
halves that net to spec section 25's own worked example (Dr Sales
Returns, Cr Cash) once both have posted, without duplicating any logic
between a "was this order paid in cash or on credit" branch.

**Purchase accounting books the payable at GOODS-RECEIPT time, not a
separate supplier-invoice event (spec section 23's own explicit
permission).** This project has no supplier-invoice/AP-invoicing step
yet — `GoodsReceipt` (Phase 10) is the only "we now owe the supplier"
signal available, so `post_purchase_to_accounting()` posts Dr Inventory
/ Cr Accounts Payable there directly, valued at each line's own
`PurchaseOrderLine.unit_cost` snapshot. A future supplier-invoice phase
can introduce a genuine two-step (accrual at receipt, reconciled
against the actual invoice) without this function's own shape changing.

**No new AR/AP ledger model — `services/ar_ap.py` queries the SAME
ledger every other report already queries (spec sections 27, 31-32's
own "use accounting journals as the financial source of truth").**
`customer_receivable_balance()`/`supplier_payable_balance()` filter
`JournalEntryLine` by its own `customer`/`supplier` dimension columns
against whichever `Account` is mapped to `ACCOUNTS_RECEIVABLE`/
`ACCOUNTS_PAYABLE` — there is no invoice engine anywhere in this ERP
yet (`SalesOrder` is not an invoice), so a duplicate AR/AP ledger table
would just be a second, driftable copy of numbers the journal already
has.

**No automatic year-end closing journal yet — a documented, honest
scope boundary (spec section 43's own explicit permission).**
`close_fiscal_year()` is the safe foundation: it requires every period
already closed, then flips the fiscal year to `CLOSED` — it does NOT
zero Revenue/Expense accounts into Retained Earnings. Instead,
`balance_sheet()` computes "Current Year Earnings" LIVE, as
Revenue-minus-Expense since the current fiscal year's own `start_date`,
and reports it as a computed Equity line — this is what makes
`Assets = Liabilities + Equity` hold true on every call, without ever
faking a closing entry that was never actually posted. A future phase
can add a real closing-journal mechanism without changing what any
report already returns for a still-open year.

**Reports never include DRAFT or unbalanced data (spec section 46) —
every report is a live query filtered to `JournalEntryStatus.ledger_statuses()`
(POSTED + REVERSED), so an unposted mistake can never leak into a
number a report shows.** `trial_balance()`/`balance_sheet()` both
return their own `is_balanced` boolean computed from the SAME query the
rest of the response uses, asserted directly by every report test
rather than merely trusted.

**Security**: identical defense-in-depth chain to every prior phase,
intentionally the STRICTEST of any module so far. `AccountViewSet`/
`FiscalYearViewSet`/`JournalEntryViewSet`/`AccountingAccountMappingViewSet`
all reach their querysets through `TenantScopedQuerySetMixin`; every
client-supplied id is resolved AND ownership-verified server-side in
`apps/accounting/resolvers.py`. Unlike Payments/Returns (where Store
Manager already holds broad approve/refund authority), Store Manager
holds NO accounting permissions at all by default — only Accountant and
Store Owner can view or touch anything in this app, reflecting spec
section 36's own explicit "accounting data is highly sensitive" emphasis.

## Employees & Workforce (Phase 18)

```text
Department (hierarchical)        JobPosition (never grants RBAC permissions)
        \\                              /
                        Employee (BusinessOwnedModel)
                    /        |         |        \\
             manager     branch    warehouse    user (optional, never auto-created/deleted)
                    \\
                     EmployeeAddress / EmergencyContact / EmployeeDocument / EmployeeCompensationProfile
```

**Employee ≠ User ≠ Job Position ≠ RBAC Role — the phase's own central
rule, enforced structurally, not just by convention.** `Employee.user`
is optional and changes through exactly two services
(`link_employee_user()`/`unlink_employee_user()`, `services/user_linking.py`)
— nothing here ever creates, deletes, or touches a `User`'s
`TenantMembershipRole`. `JobPosition` has zero relationship to
`apps.roles.Permission`/`Role`; a "Store Manager" job title and the
`STORE_MANAGER` RBAC role are two independent concepts that merely
share a name. Terminating an employee never touches their login or
permissions — that stays entirely governed by `apps.accounts`/
`apps.roles`, exactly as before this app existed.

**`Employee`/`Department`/`JobPosition` inherit `BusinessOwnedModel`
directly — the Development Rule 53 exception, and per the spec's own
explicit field list this time (unlike Phase 16's `ExpenseCategory`,
whose spec field list only ever named `tenant`).** Branch/warehouse
assignment consistency validation (`validate_employee_context()`) needs
a real `business` column to compare against, the same reasoning
`Expense`/`Account`/`FiscalYear`/`JournalEntry` already established.

**Lifecycle is a strictly linear one-way graph, five named services
only (spec section 32's own diagram, followed exactly):**
`activate_employee()`/`suspend_employee()`/`terminate_employee()`/
`resign_employee()`/`retire_employee()` — never a direct `PATCH
{"employment_status": ...}` (the update serializer simply has no such
field). `ON_LEAVE`/`INACTIVE` stay defined in the enum for schema
completeness but are deliberately unreachable via any service in this
phase — the same "defined but unreachable" pattern this project has
used repeatedly (`PaymentStatus.OVERPAID`, `TransferStatus.IN_TRANSIT`).
`is_active` is a separate, stored, denormalized flag the same five
services keep in sync — cheap to filter on directly without joining
through `employment_status`'s own semantics on every query.

**Manager hierarchy cycle prevention mirrors `Department`/`Account`/
`ExpenseCategory`'s identical "walk the chain, reject a cycle" shape**
(`services/employees.py:_validate_no_manager_cycle()`) — done in the
service, never left to the frontend. An employee cannot be their own
manager (checked explicitly, not merely as a side effect of the cycle
walk terminating).

**Addresses/emergency contacts mirror `apps.customers.CustomerAddress`
exactly** — plain `models.Model`s (tenant reached via
`employee.business.tenant`, never a direct column), the same one-
active-primary-PER-TYPE constraint technique for addresses (`HOME` and
`WORK` can each have their own primary at once) and one-active-primary-
OVERALL for emergency contacts (no natural "type" to scope multiple
simultaneous primaries by). Emergency-contact values are never logged
— only ids (spec's own privacy emphasis).

**Documents are URL-referenced, mirroring `ExpenseAttachment`/
`ProductImage` exactly** — this project has no real file-upload/
object-storage architecture anywhere yet; `file_name`/`file_type`/
`file_size` are still validated server-side (an allowlisted extension/
MIME type, a size ceiling) even though the remote bytes can't be
inspected here. Private by construction — reachable only through
`employees.document.view`/`.upload`/`.delete`, no public read path.

**Compensation is the minimal foundation the spec explicitly asks be
considered, kept deliberately small.** `EmployeeCompensationProfile`
is a single effective-dated FACT — no salary calculation, deductions,
payslips, or payroll journals exist anywhere in this app. Creating a
new profile automatically closes out the previous active one
(`effective_to` set, deactivated) — an effective-dated succession,
never two active profiles at once. Gated behind its own
`employees.compensation.*` permission, entirely separate from
`employees.employee.view` — viewing an employee's basic profile never
implies seeing their pay. No DELETE on a compensation record once
created — the same "never destructively remove financial history"
discipline this project applies everywhere else; superseding means
creating a new profile.

**No duplicate expense system — `Expense.employee` (Phase 16) is
reused directly**, exactly as the spec instructs; there is no
`EmployeeExpense` model anywhere in this app.

**POS/authentication architecture is unmodified (spec section 21).**
POS permissions continue to come entirely from RBAC via the
authenticated `User`; an `Employee` record is a purely optional HR
annotation on top of that `User`, never a replacement for it, and
nothing in `apps.pos`/`apps.accounts` changed to know this app exists.

**Security**: identical defense-in-depth chain to every prior phase.
`EmployeeViewSet`/`DepartmentViewSet`/`JobPositionViewSet` all reach
their querysets through `TenantScopedQuerySetMixin`; every client-
supplied id (`department_id`, `position_id`, `manager_id`, `branch_id`,
`warehouse_id`, `user_id`) is resolved AND ownership-verified server-
side in `apps/employees/resolvers.py`. Sensitive actions follow this
project's established separation (mirroring `expenses.expense.approve_own`/
`payments.refund.approve`): Store Manager gets day-to-day employee/
department/position/address/emergency-contact administration, but
`.terminate`/`.resign`/`.retire`/`.delete` and ALL of
`employees.compensation.*` stay Accountant/Store-Owner-tier only.

## Promotions & Discounts (Phase 19)

```text
                        PROMOTION ENGINE (apps.promotions.services.engine)
                                      │
                 ┌────────────────────┼────────────────────┐
                 ↓                    ↓                     ↓
               SALES                 POS            future E-COMMERCE
                 │                    │                     │
                 └────────────────────┼─────────────────────┘
                                      ↓
                                 SALES ORDER
                                      ↓
                                   PAYMENT
```

**One Promotion Engine, many sales channels — the phase's own central
rule.** `apps.promotions.services.engine.evaluate_promotions()` is the
single function that ever computes a discount; the preview endpoint
(`POST /promotions/validate/`), the Sales confirm-time signal, and the
POS checkout path all call the exact same function with the exact same
eligibility/stacking/calculation logic. No `POSPromotion`/`POSDiscount`/
separate Sales discount engine exists anywhere.

**`Promotion`/`CouponCode`/`PromotionUsage` inherit `BusinessOwnedModel`
directly — the Development Rule 53 exception, continued from Phase 16-18
— and per the spec's own explicit field list this time**, for the same
reason as always: branch-scope validation needs a real `business` column
to compare against.

**No separate `is_active` boolean alongside `status` (spec section 6
suggests one) — the OPPOSITE choice from Employee, and deliberately so.**
`Promotion.status` only ever stores 4 values a service writes (`DRAFT`/
`ACTIVE`/`PAUSED`/`ARCHIVED`); "is this promotion currently live" is
*exactly* `status == ACTIVE` plus the time window — a second boolean
would be perfectly redundant, not a genuinely separate axis the way
Employee's `is_active` was (5 independent lifecycle services keeping a
real second question in sync). This follows the OTHER established
precedent instead — Product/Customer/Category/Brand each keep only one
of the two. See Development Rule 60.

**`SCHEDULED`/`EXPIRED` are real enum members that are never written by
any service — only ever read back from `Promotion.computed_status`,**
derived live from `start_at`/`end_at` at read time. This fully honors
spec section 8's 6-state list (`DRAFT`/`SCHEDULED`/`ACTIVE`/`PAUSED`/
`EXPIRED`/`ARCHIVED`) without a cron job ever having to flip a stored
status the instant a window opens or closes — an `ACTIVE` promotion
simply stops matching anything in `evaluate_promotions()`'s own
`start_at`/`end_at` filter the moment its window lapses. See
Development Rule 61.

**No `PromotionAction`/`PromotionRule` polymorphic model (spec sections
39-40, 60 explicitly leave this open).** One promotion has exactly one
discount action and a small, fixed set of typed conditions
(`promotion_type`/`percentage`/`fixed_amount`/`maximum_discount_amount`/
`minimum_order_amount`/`minimum_quantity`), so they live as plain columns
directly on `Promotion` rather than a child table that would only ever
hold one row per promotion. Multi-value conditions DO get their own
tables — `PromotionProductTarget`/`PromotionVariantTarget`/
`PromotionCategoryTarget`/`PromotionBrandTarget`/`PromotionCustomerTarget`/
`PromotionCustomerGroupTarget`/`PromotionBranchTarget` — because those are
genuinely one-to-many, never an unrestricted JSON expression engine.

**`Promotion.code` (an internal reference label) and `CouponCode` (the
customer-facing redeemable code) are deliberately two different things**
— resolving the spec's own section 9/27 overlap: a promotion with zero
`CouponCode` rows auto-applies with no code entered at all (spec section
9's own example); a promotion with one or more coupons requires a
matching, valid code before it is even considered eligible
(`Promotion.requires_coupon`). `CouponCode` extends `BusinessOwnedModel`
independently (not merely reached through `promotion.business`)
specifically so its own `code` can be enforced unique PER BUSINESS
across every promotion with one DB constraint, matching spec section
27's literal "unique within tenant."

**Discount calculation (`services/engine.py`) is Decimal-exact and
capped at every level**: a percentage discount is rounded once
(`ROUND_HALF_UP`, 4 places) then capped at `maximum_discount_amount` if
set; a fixed discount is capped at the eligible amount; a LINE_LEVEL
discount is distributed across eligible lines proportionally to each
line's own subtotal share via a largest-remainder-style split (the last
line, in a stable key order, absorbs the rounding remainder) so the
per-line shares always sum to EXACTLY the computed total — never
independently rounded per line in a way that could drift.

**Stacking is one deterministic ordered walk (spec sections 24-26), not
a separate "resolve conflicts" pass**: candidates are sorted `-priority,
created_at, pk`; a running `exclusive_locked` flag means once ANY
`EXCLUSIVE` promotion has applied, nothing else in the same evaluation
can join it, and an `EXCLUSIVE` candidate is itself rejected if anything
has already applied. `STACKABLE` promotions simply keep applying in
priority order until the list is exhausted.

**Promotion discount is layered ADDITIVELY on top of the already-
existing, already permission-gated MANUAL discount fields from Phase
12/13 (`SalesOrderLine.discount_amount`/`POSCartItem.discount_amount`,
gated by `sales.order.override_price`/`pos.discount.apply`) — never
overwriting them.** Phase 19 closes the one gap those fields always had
(no server-authoritative, promotion/coupon-driven discount existed
before this phase); it does not re-litigate or duplicate the already-
correct manual-discretionary-discount permission model from Phase 12/13.
The combined discount is still capped so a line/order total can never go
negative (spec section 10).

**Usage is recorded ONLY at SalesOrder CONFIRMATION, via a decoupled
signal (`apps/promotions/signals.py`) — never at draft-creation or
preview time (spec sections 32, 66), and never by editing
`apps.sales`/`apps.pos`'s own service files (Development Rule 56,
continued).** The signal reacts to `sales.SalesOrder`'s own `post_save`,
checking `instance.status == "confirmed"`; it is idempotent by
construction — `apply_and_record_promotions_on_confirm()`'s very first
check is "does a `PromotionUsage` already exist for this order", which
is also what stops its own recalculation `.save()` at the end from
recursing forever through the same receiver. Cancelling a CONFIRMED
order with recorded usage REVERSES it (`PromotionUsage.is_reversed`/
`reversed_at`) rather than deleting it — the historical row always
stays, exactly the "reversal, not deletion" discipline Phase 15/17
already established (Development Rule 57).

**Concurrency (spec section 30)**: `apply_and_record_promotions_on_confirm()`
re-validates each promotion's/coupon's usage count under a fresh
`select_for_update()` — even though the read-only `evaluate_promotions()`
moments earlier already checked it without one — combined with
`PromotionUsage`'s own `UniqueConstraint(promotion, sales_order)`, so a
usage limit of 1 can never be granted to two concurrently-confirmed
orders, proven by a real `TransactionTestCase` with two threads.

**POS integration (spec section 47) reuses the exact Phase 14 `tenders=`
precedent** — `checkout_pos_cart()` gained one more optional, additive
parameter (`coupon_code=None`), stored onto the new `SalesOrder.
applied_coupon_code` field (itself a Phase 19 extension of an earlier
phase's model, mirroring Phase 15's own `SalesOrderLine.returned_
quantity` addition) — and the cart is now linked to its resulting
`SalesOrder` a few lines EARLIER than before (still inside the same
atomic transaction, same final committed state) specifically so the
confirm-time signal can tell a POS-originated confirmation apart from a
plain Sales one (`sales_order.pos_cart.exists()`) and apply the correct
`channel_scope`.

**Returns integration (spec section 45) needed ZERO changes to
`apps.returns`.** A return already refunds based on `SalesOrderLine.
line_total` — its own already-frozen, historical, discount-inclusive
figure (Phase 15's `calculate_return_line_refund_amount()`) — which by
construction already reflects whatever this phase wrote into
`discount_amount`/`line_total` at confirm time. Proven by an integration
test that changes nothing in `apps.returns` at all.

**Security**: `evaluate_promotions()` never accepts a client-supplied
discount/final-price parameter — it has none; every number it produces
comes from a DB-stored `Promotion`/`CouponCode` row and a server-resolved
`Product`/`ProductVariant` price. The `/promotions/validate/` preview
endpoint recalculates from resolved records exactly the same way, so a
`{"discount": 999999}` anywhere in a request body is simply not a field
any serializer here accepts. `promotions.promotion.override` (spec
sections 55-56) is a separately-grantable permission, checked only in
`ValidatePromotionsView`, that lets an authorized user bypass a
promotion's SOFT eligibility conditions (target mismatch, minimum order/
quantity) — it can never resurrect an inactive/expired/wrong-currency/
wrong-channel promotion, bypass a coupon's own validity, or exceed a
usage limit; those stay hard invariants. Store Manager/Sales Manager get
day-to-day promotion administration but not `.override` — the
established `expenses.expense.approve_own`/`payments.refund.approve`
sensitive-action separation, continued.

## Loyalty & Customer Rewards (Phase 20)

```text
Customer (Phase 11)
   ↓
LoyaltyAccount ──→ LoyaltyProgram
   ↓                    ↓
LoyaltyTier      earning/redemption rates
   ↓
LoyaltyPointTransaction (immutable ledger)
   ↑                              ↑
Sales/POS CONFIRMED       SalesReturn COMPLETED
(earning)                 (proportional reversal)
```

**One Loyalty Engine, many sales channels — mirroring Phase 19's own
central rule exactly.** `apps.loyalty.services.earning.process_loyalty_
for_sale()` is reached from a single `sales.SalesOrder` post_save signal
— the SAME signal-based integration Sales and POS both flow through
(checkout_pos_cart confirms a SalesOrder exactly like plain Sales does),
so there is no `POSLoyalty`/`POSPoints` anywhere.

**`LoyaltyProgram`/`LoyaltyAccount`/`LoyaltyPointTransaction` inherit
`BusinessOwnedModel` directly — the Development Rule 53 exception,
continued from Phase 16-19 — per the spec's own explicit field list.
`LoyaltyTier` is deliberately a PLAIN model instead**, reached via
`program.business.tenant` — giving it its own independent `tenant` FK
(as the spec's own section 12 field list literally names) would risk
disagreeing with `tier.program.business.tenant` for zero benefit, the
same "no redundant ownership column" discipline `PromotionProductTarget`/
`SalesOrderLine` already established.

**Tier qualification is LIFETIME-POINTS ONLY — `minimum_spend`-based
qualification was deliberately not built (spec sections 13, 41's own
explicit steer).** Section 41 recommends lifetime qualification
specifically so redeeming points never causes an accidental downgrade;
building both would mean two parallel, sometimes-conflicting
qualification systems for what the spec calls a "keep it simple" phase.
`LoyaltyAccount.lifetime_points_earned` is decremented ONLY by a
REVERSAL undoing a prior EARN (a return) — never by REDEEM — so spending
points never demotes a customer's tier.

**No separate `LoyaltyEarningRule`/`PromotionAction`-style child table
for earning/redemption config (spec section 20's own "do not create a
massive generic rule engine").** `points_per_currency_unit` (earning)
and `redemption_value_per_point` (redemption) are two independent
Decimal rates directly on `LoyaltyProgram` — a program may reasonably
earn more generously than it redeems, so one is never derived from the
other.

**THE LEDGER IS THE SOURCE OF TRUTH — `LoyaltyAccount.points_balance`/
`lifetime_points_earned`/`lifetime_points_redeemed` are stored
PROJECTIONS, never independently writable (spec section 18).**
`services/ledger.py::_post_transaction()` is the ONE place a
`LoyaltyPointTransaction` is ever created and the ONE place those three
fields are ever written — every other service (earning, redemption,
adjustments, returns, expiration) calls it rather than touching
`LoyaltyAccount` directly. `LoyaltyPointTransaction.save()`/`delete()`
both refuse anything but the initial insert (mirrors `JournalEntry`/
`PromotionUsage`'s own immutable-once-posted discipline) — a correction
is always a new `REVERSAL`/`ADJUSTMENT_OUT` row, never an edit.
`LoyaltyAccountViewSet`'s own PATCH accepts zero fields — there is
nothing left safe to mutate directly once every real field has its own
dedicated, audited action.

**Qualifying spend policy (spec sections 21-23, decided once, here):**
`SUM(line.line_subtotal - line.discount_amount)` across every sold
line — eligible merchandise after discounts (Phase 19's own promotion
discounts already folded into `line.discount_amount` by the time this
signal fires, satisfying spec section 22 automatically), deliberately
EXCLUDING all tax/shipping/other_charges. Raw points
(`qualifying_spend × points_per_currency_unit × tier_multiplier`) are
TRUNCATED to a whole number — never fractional, never rounded up.

**Returns integration — proportional, capped, using the ORIGINAL sale's
own rate (spec sections 34-37).** `reverse_loyalty_for_return()` finds
the original EARN transaction by the SALE's own reference (never by
re-resolving "today's default program", which could have changed),
re-applies that transaction's own effective rate
(`points / source_amount`) to the return's `total_refund_amount`, floors
it, and clamps it so the RUNNING TOTAL of every reversal ever posted
against that same original sale — across however many separate partial
returns — never exceeds the original EARN's own points. Proven by a
test that returns the same 2-unit sale across two SEPARATE return
transactions and checks the combined reversal never exceeds what was
originally earned.

**Point expiration — a minimal FIFO lot allocation replayed from the
ledger itself, not a separate `PointLot` table (spec sections 43-46's
own explicit instruction).** `_lot_remaining_by_transaction()` replays
an account's entire transaction history in order: every EARN/BONUS/
ADJUSTMENT_IN opens a "lot"; every REDEEM/ADJUSTMENT_OUT/negative
REVERSAL/already-posted EXPIRATION consumes the OLDEST remaining
eligible lot(s) first. `expire_points()` then posts an EXPIRATION
transaction for whatever's actually still left in each now-overdue lot
— never more than that, and idempotent per lot (`reference_type=
EXPIRATION, reference_id=<lot transaction id>`). No Celery/scheduler is
configured anywhere in this project (checked before writing this,
mirroring Phase 16's own `generate_recurring_expenses` precedent
exactly) — `manage.py expire_loyalty_points` is safe to invoke from
whatever future infrastructure adds one.

**Redemption's integration boundary is a deliberate simplification
(spec section 31's own "do not build a complex point-reservation
subsystem unless required"): Loyalty computes/validates the redemption's
CURRENCY VALUE and posts the ledger transaction; applying that value
onto a SalesOrder/POSCart's own EXISTING `discount_amount` field remains
the caller's job** — the same already-permission-gated manual-discount
mechanism Phase 12/13 already have, never a new automatic confirm-time
signal the way Phase 19's promotion discount is. This was chosen
specifically to avoid two independent confirm-time signals (this app's
earning signal and Phase 19's own) racing to rewrite the same
`SalesOrder.discount_amount` field. A redemption's value is NEVER
accepted from the client — only a whole-number `points` value is, and
`calculate_redemption_value()` is the sole place a currency amount is
ever derived from it.

**Concurrency (spec section 32)**: every balance-changing service
(`redeem_points`, `adjust_points`, `process_loyalty_for_sale`,
`reverse_loyalty_for_return`) wraps its entire `lock_account() +
_post_transaction()` sequence in one `transaction.atomic()` block and
locks the `LoyaltyAccount` row with `select_for_update()` before ever
reading its balance — proven by real-thread `TransactionTestCase`s for
both concurrent redemption (a balance of 500 can never satisfy two
simultaneous 400-point redemptions) and concurrent earning (two
simultaneous $100 sales both correctly add to 200 points, no lost
update).

**Idempotency (spec section 33)**: `LoyaltyPointTransaction`'s own
`UniqueConstraint(loyalty_account, reference_type, reference_id,
transaction_type)` — mirroring `PromotionUsage`'s own — means a retried
EARN/REVERSAL for the exact same source event can never be double-posted,
DB-enforced, not just app-level. A repeated `post_save` on an
already-processed `SalesOrder`/`SalesReturn` (e.g. an unrelated notes
edit) is a proven no-op.

**Security**: `LoyaltyAccountViewSet`/`LoyaltyProgramViewSet`/
`LoyaltyTierViewSet` all reach their querysets through
`TenantScopedQuerySetMixin`; every client-supplied id is resolved AND
ownership-verified server-side in `apps/loyalty/resolvers.py`
(Development Rule 12). `loyalty.account.adjust`/`loyalty.account.
override` are separately-grantable, sensitive permissions Cashiers never
hold by default (spec section 56's own explicit instruction) — Cashiers
get `loyalty.account.view`/`.redeem` only, matching real POS use
(looking up and redeeming a customer's points at checkout) without any
balance-correction authority. Store Manager/Sales Manager get day-to-day
loyalty administration but not `.adjust`/`.override` — the established
`expenses.expense.approve_own`/`promotions.promotion.override`
sensitive-action separation, continued.

## Reports & Analytics (Phase 21)

```text
                 EXISTING ERP DATA
                       │
        ┌──────────────┼──────────────┐
        ↓              ↓              ↓
      SALES        INVENTORY       ACCOUNTING  ...
        │              │              │
        └──────────────┼──────────────┘
                       ↓
               REPORTING ENGINE (apps.reports — no models of its own)
                       │
        ┌──────────────┼──────────────┐
        ↓              ↓              ↓
     DASHBOARD       REPORTS        EXPORTS
```

Full documentation, including every KPI's exact formula and every
domain's own endpoint reference, lives in **`docs/reports/`** (start at
`REPORTS_ARCHITECTURE.md`) — this section covers only the architecturally
significant decisions.

**`apps/reports` owns NO models and NO migrations that create tables —
this is the phase's own central rule.** Every number returned is
computed on demand from data 20 prior phases already own; nothing here
ever creates a sale, adjusts stock, or posts a journal entry. A
selector function (`apps/reports/selectors/*.py`) takes a tenant and
already-resolved filters, runs ONE (or a small, fixed number of)
database-aggregated queries, and returns a plain, JSON-safe dict —
never `Model.objects.all()` summed in Python.

**Business-timezone-aware period resolution is the true foundation**
(`apps.reports.dates.Period`/`resolve_period()`): "today"/"this week"/
"this month"/etc. are resolved against the TENANT's own `timezone`
field (Phase 02), never the server's. `Period.previous()` returns the
immediately-preceding period of the SAME length, which is how every
comparison/growth figure is computed — `calculate_growth()`/
`safe_divide()`/`safe_percentage()` (also in `dates.py`) return `None`,
never `Infinity`/`NaN`, whenever a denominator is zero, and are the
ONLY place any ratio in this app is ever computed.

**"Net Sales" has exactly one definition, reused everywhere** (`gross
sales − discounts − returns`, `apps.reports.selectors.sales.
sales_summary()`) — the per-product/category/brand breakdown reports
re-derive the SAME subtraction order rather than a narrower "gross minus
discount only" figure, specifically so every report's numbers reconcile
with each other. See `docs/reports/REPORT_DEFINITIONS.md` for the full
formula list (Net Sales, Gross Profit, Margin %, AOV, Return Rate,
Inventory Turnover, CLV, Promotion ROI, ...).

**Financial reports are THIN wrappers over Phase 17's own accounting
services, never a competing calculation** — `apps.accounting.services.
reports.{profit_and_loss,balance_sheet,trial_balance}` are called
directly; the only transformation `apps/reports` performs is expanding
the raw `Account` model instances those functions return into a
JSON-safe `account_id`/`account_code`/`account_name` shape (a bug caught
during this phase's own live testing — `Account` isn't JSON-serializable
on its own). Cash Flow (no such report exists in Phase 17), AR/AP aging
by due date (no invoice model exists anywhere in this ERP), and tax-by-
rate (no tax-rate engine exists) are all documented as genuinely
**unavailable** rather than approximated — each returns `{"available":
false, "reason": ...}` instead of inventing a number (spec's own
explicit permission to expose a limitation rather than silently
approximate a financial figure).

**Inventory value/COGS reuse `Product.cost_price` — the same
"best-effort" field Phase 17's own posting engine already established**
as this project's one official valuation input; no second FIFO/weighted-
average engine was built. Inventory aging (no per-unit lot/cost exists
on `StockMovement`) uses a documented approximation — days since the
most recent stock-INCREASING movement — rather than a fabricated
purchase date.

**The dashboard's PROFIT-sensitive section is gated by a SEPARATE
permission, `reports.advanced.view`, layered on top of `reports.
dashboard.view`** — mirroring `products.product_cost.view`'s own
"separate sensitive sub-resource" precedent from Phase 06. A Cashier
holding only `reports.dashboard.view` gets a dashboard response with no
`profit`/`margin_percent`/`receivables_payables` keys at all (verified
by test, not just documented) — satisfying spec section 68's own
explicit "Cashiers should NOT automatically see profit/full accounting"
without needing a role-name check anywhere.

**CSV export requires a SEPARATE `.export` permission on top of the
report's own `.view`, and runs through the IDENTICAL selector call and
resolved filters as the ordinary JSON response** — never a second,
unfiltered query (spec section 82's own "never export unrestricted
data"). The query parameter is deliberately `?export=csv`, not
`?format=csv` — DRF's own `URL_FORMAT_OVERRIDE` already reserves
`format` for content-negotiation, and this project registers no CSV
renderer there, so `?format=csv` would make DRF itself reject the
request with a 404 before the view ever ran (caught during this phase's
own live testing). Excel/PDF are deliberately not implemented — this
project has no `openpyxl`/`xlsxwriter` dependency, and CSV already opens
natively in Excel/Sheets/Numbers.

**No per-branch row-level RBAC restriction is introduced (a deliberate,
documented scope decision)** — this project's RBAC has never been
row/branch-scoped in any of the 20 prior phases; every permission is
tenant-wide once granted. Branch reports support a `?branch=` filter so
a manager's own dashboard can be scoped to their branch by URL, but a
first-of-its-kind branch-scoped authorization layer is left for a future
phase, documented explicitly in `apps/reports/selectors/branches.py`
rather than silently half-built.

**Security**: every filter id (`branch`/`warehouse`/`category`/`brand`/
`product`/`customer`/`supplier`/`employee`) is resolved through
`apps/reports/resolvers.py` before it ever reaches a selector — a
well-formed id belonging to a different tenant 404s (Development Rule
12), proven by a malicious-cross-tenant-filter test mirroring every
earlier phase's own such test.

## Notifications & Alerts (Phase 22)

```text
ERP MODULE (Sales/Inventory/Purchasing/Expenses/Returns/Payments/Accounts)
    │  post_save signal (apps/notifications/signals.py) — additive only
    ↓
NotificationEvent → emit_event() → rule resolution → RBAC recipients
    ↓
Notification row(s), one per recipient
    │
    ├── IN-APP: the row itself IS the delivery
    └── EMAIL: NotificationDelivery row, sent via transaction.on_commit,
               retried by `manage.py retry_notification_deliveries`
```

Full documentation lives in **`docs/notifications/`** (start at
`NOTIFICATION_ARCHITECTURE.md`) — this section covers only the
architecturally significant decisions.

**One model backs both "notifications" and "alerts"** (spec section
5) — `apps.notifications.models.Notification`. Whether a row is
"alert-shaped" is derived from `constants.ALERT_TYPES` (a
`notification_type` set), never a stored boolean — the same "don't add
a redundant column" reasoning `Promotion.status` already established
(Development Rule 60).

**No large notification implementations inside ERP business logic**
(spec section 3) — every hook in `apps/notifications/signals.py` is a
`post_save` receiver keyed by a STRING model label
(`sender="inventory.InventoryBalance"`), the exact pattern
`apps.loyalty.signals`/`apps.promotions.signals` already established in
Phases 19-20. Zero edits to Sales/Inventory/Purchasing/Expenses/
Returns/Payments/Accounts' own files. Most hooks detect a status
transition via `"status" in (update_fields or ())` before comparing the
new value — every observed service function already calls
`.save(update_fields=[...,"status",...])` on its own transitions,
confirmed by inspection before writing a single signal.

**Deduplication uses TWO different mechanisms for two different
shapes** (spec sections 11-13, 49, 65): a partial-unique `dedup_key`
(ACTIVE rows only) for a CONTINUOUS CONDITION this app can also
affirmatively resolve (`LOW_STOCK`/`OUT_OF_STOCK`/`*_APPROVAL_REQUIRED`
— replenishing stock or approving a PO auto-resolves every recipient's
copy at once); an unconditional-unique, day-bucketed `source_event_id`
for a ONE-SHOT event or a RECURRING-BUT-THROTTLED reminder
(`PROMOTION_ENDING_SOON`/`COUPON_NEAR_LIMIT`/failed-login `SECURITY_ALERT`)
that nothing ever explicitly resolves. Using `dedup_key` for the second
shape would have been a real bug — the alert would notify once, ever,
and then silently never fire again.

**"My inbox is mine" — manual actions are always per-recipient; only
automatic resolution is shared.** `emit_event` fans out one row per
qualifying recipient; read/dismiss/acknowledge/resolve only ever touch
the CALLER's own row (no extra RBAC permission needed — see below). Only
the underlying condition clearing (stock replenished, a PO approved)
closes every recipient's copy of that alert at once, via
`services.resolve_by_dedup_key`.

**RBAC decides recipients — never a role name, never a blind
broadcast** (spec sections 53, 91). `apps.roles.engine.
users_with_permission(tenant, code)` (a new, PURELY ADDITIVE function on
Phase 04's own engine — the reverse of `has_permission`) resolves "every
active member holding this permission" for an `AlertRule`'s
`recipient_permission_code`. Because `STORE_OWNER` holds every
non-platform permission by design, the owner is a legitimate recipient
of nearly everything by construction — a deliberate trade-off (not a
bug), mitigated by `NotificationTypePreference` letting anyone,
including the owner, unsubscribe from a type they find noisy, rather
than this app hard-coding a role-name exception.

**AlertRule — one per (business, event_type), relational fields over
JSON where it matters** (spec section 30): `severity`/`priority`/
`threshold_value`/`comparison`/`recipient_permission_code`/
`cooldown_minutes` are real columns; only `channels` (a short, flat list
of enum values) is JSON. No row is required to exist — `rules.
resolve_effective_rule()` falls back to a built-in `DEFAULT_ALERT_RULES`
catalog when a tenant hasn't configured its own, the same "row optional,
code supplies the default" precedent `InventorySettings` established in
Phase 08. `AlertRule.clean()` validates `recipient_permission_code`
against the real `Permission` catalog and `channels` against
`constants.IMPLEMENTED_CHANNELS` — never an arbitrary Python/SQL
condition anywhere on this model (spec section 83).

**No Celery — plain functions + management commands, exactly Loyalty's
own precedent.** No task queue exists anywhere in this project;
`apps/notifications/tasks.py` holds plain, directly-callable functions
(`deliver_email`, `retry_failed_deliveries`, `run_periodic_alert_checks`,
`send_daily_digest`/`send_weekly_digest`, `cleanup_expired_notifications`),
called both by `transaction.on_commit` at dispatch time AND by a
management command a cron entry runs — the identical shape
`apps.loyalty.services.expiration.expire_points_for_tenant` already
established in Phase 20.

**Transaction safety** (spec section 80): the actual email send is
scheduled via `transaction.on_commit` inside `emit_event` — it never
fires until the CALLER's own transaction (a sale confirmation, an
expense approval, ...) has actually committed, and any failure inside it
is caught and recorded on a `NotificationDelivery` row, never raised
back into the business transaction that triggered it.

**Security alerts are limited to what this ERP's auth system actually
supports** (spec section 24) — 5 consecutive failed logins and a
password change, both self-notifying the affected user across every
tenant they belong to. "New login/device" and generic "suspicious
access" are NOT implemented: no device-fingerprint system exists
anywhere in this project. Customer-facing Loyalty notifications (reward
earned/redeemed, points expiring, tier changed) are catalog-only for the
same kind of reason — `Customer` (Phase 11) has no authentication/inbox
anywhere in this ERP yet, so there is no recipient to deliver into;
deferred to the future customer-portal/e-commerce phase, documented in
`docs/notifications/NOTIFICATION_TYPES.md` rather than silently skipped.

**Accounting integrity check is a thin wrapper, never a competing
calculation** — `periodic_checks.check_accounting_integrity` calls
Phase 17's own `balance_sheet()` and reads its already-computed
`is_balanced` flag; it never recomputes Assets/Liabilities/Equity
itself, and never auto-corrects a real imbalance (spec section 23).

**Retention is category-based, never unlimited** (spec sections 76-77):
180 days for ordinary notifications, 365 days for CRITICAL types
(security/accounting-integrity/system), an explicit `expires_at` always
honored first. Hard-deleted by `manage.py cleanup_notifications` — a
notification is an inbox record, not the accounting/audit record of the
underlying event (which stays exactly as durable as its OWN owning
phase already makes it).

## Documents & File Management (Phase 23)

```text
ERP MODULE                                 apps.documents.services
(Products/Suppliers/Sales/Purchasing/...)         │
    │                                       (the ONE insert point)
    v                                              │
File (metadata) + physical bytes    <───────────────┘
    │        in PRIVATE_STORAGE_ROOT or PUBLIC_MEDIA_ROOT — never both
    ├── Document       (invoices/receipts/POs/credit notes/uploads)
    ├── Attachment      (generic — Supplier/Customer/PO/GoodsReceipt/Business)
    └── ProductImage.file / ProductVariantImage.file   (Phase 06/07, extended)
```

Full documentation lives in **`docs/documents/`** (start at
`DOCUMENT_ARCHITECTURE.md`) — this section covers only the
architecturally significant decisions.

**Database stores metadata; storage stores bytes — never the other way
round** (spec section 2). `apps.documents.storage.StorageBackend` is the
one abstraction every upload/download goes through
(`LocalStorageBackend` today; an `S3StorageBackend` slots in later with
zero change to any caller — spec section 25).

**TWO storage roots, never one — the load-bearing security decision of
this phase** (spec sections 2-3, 31-34): `PUBLIC_MEDIA_ROOT` (product
images, served directly under `PUBLIC_MEDIA_URL`) and
`PRIVATE_STORAGE_ROOT` (every business document — invoices, receipts,
supplier/customer/employee files), which is NEVER wired into any
urlpattern anywhere in this project. The only way a private file's bytes
ever leave the server is `views.py` streaming an authenticated
`FileResponse` after tenant + RBAC + object checks.

**Three prior phases already had a "file reference" model, all
URL-only, all explicitly deferring real upload handling to this exact
phase** — `ProductImage`/`ProductVariantImage` (Phase 06/07),
`ExpenseAttachment` (Phase 16), `EmployeeDocument` (Phase 18). Rather
than replacing any of them, this phase adds an OPTIONAL `file` FK
(pointing at the new `File` model) to each, alongside their existing URL
field — both paths coexist permanently, enforced by a `CheckConstraint`
requiring exactly one. The service/view layer is fully wired for
Product images (a new `POST /products/{id}/images/upload/` multipart
endpoint); `ExpenseAttachment`/`EmployeeDocument` get the schema only
this phase (their own upload endpoint is documented, deliberate future
work — see `DOCUMENT_ARCHITECTURE.md`) — Development Rule 101/102's
"do not rewrite/duplicate an existing module" applied to a schema
decision, not just to code.

**A NEW generic `Attachment` model, allowlisted server-side, for every
entity with no attachment mechanism yet** (Supplier, Customer,
PurchaseOrder, GoodsReceipt, BusinessProfile — `registry.py`) — spec
section 10's own explicit warning ("never assume that knowing an object
ID grants access") is satisfied by requiring `entity_type`/`entity_id`
on EVERY call including DELETE, resolving the owning object through its
OWN tenant-scoped lookup every time, and requiring TWO permissions
(the entity's own `.view`, AND `documents.document.upload`/`.delete`) —
mirroring Phase 21's own "separate `.export` permission on top of
`.view`" precedent. `Expense`/`Employee` are deliberately excluded from
this allowlist — they already have their own attachment mechanism.

**Real byte-signature validation, never Content-Type/extension alone**
(spec sections 19, 23): `validators.py` sniffs magic numbers against a
strict allowlist and, for images, re-verifies with Pillow (format +
dimensions) — a `.jpg` that isn't actually a JPEG is rejected regardless
of what its extension or the client's `Content-Type` header claimed.

**Storage keys are always server-generated, never the client's filename**
(spec sections 26-27, 66): `tenant/<tenant public_id>/<uuid4>.<ext>` —
path traversal is structurally impossible since no path segment is ever
built from user input.

**PDF generation is a thin renderer, never a second calculation**
(spec sections 35-42, Development Rule 67's continuation): every
generator (`document_generators.py`, reportlab) reads an ALREADY-
CONFIRMED business record's own already-computed totals/lines —
`SalesOrder.total_amount`, `PurchaseOrderLine.line_total`,
`SalesReturn.total_refund_amount`. Numbering reuses the SOURCE record's
own number (`order_number`/`po_number`/`return_number`) — this project
has never had a separate Invoice model, so inventing a parallel `INV-`
sequence would itself violate spec section 41's "never generate document
numbers independently in multiple modules". Generation is idempotent per
source record (regenerating returns the existing FINAL document, never a
duplicate) and gated by the same lifecycle preconditions the source
record's own status machine already enforces (can't invoice a draft
sale, can't credit-note an incomplete return).

**Immutable financial documents** (spec sections 45-46): a generated
document is created directly `FINAL`; `replace_document_file` refuses
outright once a document reaches `FINAL`/`CANCELLED`/`ARCHIVED` — a
correction is a new document, never an edit of the original PDF's bytes.
`DocumentFile` (a version-history through-table) exists for the
DRAFT/GENERATED documents that genuinely do need controlled
regeneration.

**Storage quota, locked under `select_for_update()`** (spec sections
64-65) — one `StorageUsage` row per business, reserved BEFORE the
storage write and released on any failure; proven under real concurrent
threads (mirroring Loyalty's own Phase 20 concurrency-test pattern) that
5 simultaneous uploads against room for exactly one never let more than
one through.

**Soft delete + a grace period, never an immediate hard delete** (spec
sections 61-63): a removed file is marked `DELETED` and its quota
released immediately, but its storage bytes survive
`DELETED_FILE_GRACE_PERIOD_DAYS` (7) — and are only then physically
removed if STILL unreferenced by anything (`services.
is_file_referenced`, checked across every referrer model explicitly).
Only `REPORT_DOCUMENT` (a disposable export) is exempt, expiring
immediately past its own shorter retention window.

**Security**: every filter/lookup is tenant-scoped before it ever
reaches a `File`/`Document`/`Attachment` row — a well-formed id from
another tenant 404s (Development Rule 12). `?inline=true` on a download
is honored ONLY for an actual image; a PDF/CSV/DOCX always forces a
download, closing off inline-rendering-as-stored-content risk.

## Settings & Business Configuration (Phase 24)

```text
Settings row  →  read by an existing module's OWN service  →  that
                  module's OWN existing business logic decides behavior
```

Full documentation lives in **`docs/settings/`** (start at
`SETTINGS_ARCHITECTURE.md`) — this section covers only the
architecturally significant decisions.

**Configuration, never business logic** (spec sections 97-98) — three
live integrations prove the pattern rather than just asserting it:
(1) `apps.settings.services.resolve_document_prefix` is consulted from
`apps.purchasing.services.numbering.next_document_number` (Phase 10,
extended additively) so EVERY document type (Sales/Purchasing/Expenses/
Returns/Customers all already call that one function) picks up a
tenant's own configured prefix with zero change to any of their own
wrapper functions — and a prefix change can never renumber or collide
with an already-issued number, because `DocumentSequence`'s own counter
is keyed by `document_type`, never by the prefix string; (2)
`apps.documents.document_generators.generate_invoice_pdf`/
`generate_receipt_pdf` (Phase 23) gained an OPTIONAL `document_settings`
parameter, `None` rendering exactly as before this phase existed; (3)
`apps.inventory.models.InventorySettings.default_allow_negative_stock`
(Phase 08) is reused completely unchanged as the negative-stock
setting spec section 26 asks for — never duplicated.

**Do not duplicate existing models — inspected exhaustively first**
(spec section 5): Business identity is `Tenant` (Phase 02) +
`BusinessProfile` (Phase 05), composed into ONE read/write facade at
`/api/v1/settings/business/` together with a new, deliberately minimal
`BusinessSettings` holding ONLY the fields that genuinely didn't exist
yet (contact/social links, date/time/number-format display hints,
multi-currency flags). Accounting Settings and Notification Settings
are documented as NOT built at all — Phase 17's own Chart of
Accounts/mappings and Phase 22's own `AlertRule`/`NotificationSettings`
already fully cover those scopes; a frontend "Settings" section calls
THEIR endpoints directly rather than a second, competing surface here.

**No tax-rate engine exists anywhere in this project** (confirmed by
inspection, the same gap Phase 21's own tax report already found and
reported unavailable) — `TaxSettings` therefore holds only the
DISPLAY/behavioral flags that need no rate engine at all
(`tax_enabled`, `prices_include_tax`, `tax_display_mode`); spec section
19's own "Default Tax" field is deliberately not implemented rather
than inventing a rate nothing would ever read.

**Currency is a shared system catalog, never duplicated per tenant**
(spec section 16) — a new `Currency` model (system rows, seeded,
mirroring `Unit`/`PaymentMethod`'s own precedent) that `Tenant.currency`
(unchanged since Phase 02) is validated against. **Base currency is
protected once real financial history exists** (spec section 70) —
blocked the moment the tenant has any `SalesOrder`/`PurchaseOrder`/
`JournalEntry`, verified live against a real posted sale, and gated
behind a NEW, stricter `settings.setting.manage` permission on top of
plain `.update`.

**Branch overrides exist for exactly the two scopes spec section 62
names explicitly** — `POSSettings` and `DocumentSettings` — via a
nullable `branch` FK and two partial `UniqueConstraint`s (`branch IS
NULL` = the business default, `branch` set = that one branch's
override), the same NULL-means-default shape `Role.code`/
`PaymentMethod.code`'s own system-vs-tenant split already established.
`services.resolve_pos_settings`/`resolve_document_settings` are the ONE
place that hierarchy is ever resolved.

**E-commerce settings are genuinely new scaffolding, not a duplicate of
anything** (spec sections 51-57, 84-85) — `Store` (many per business,
globally-unique domain, sync-mode CHOICES with no engine behind them
yet, honestly labeled rather than falsely claiming real-time sync) and
`StoreAPICredential` (a raw secret shown exactly once at creation,
never persisted — only its SHA-256 hash is — never retrievable again,
revocation-only, gated behind its own dedicated
`settings.store_credential.*` permissions).

**User preferences are structurally separate from business settings**
(spec section 49) — `UserPreference` is `TenantOwnedModel` + a `user`
FK (one row per person per tenant, mirroring `apps.notifications.
NotificationSettings`' own Phase 22 precedent), never a
`BusinessOwnedModel` — a theme/language/timezone override changes
nothing for anyone else, verified by test that the SAME user's
preference in two different tenants they both belong to never leaks
across the boundary.

**Never mass assignment** (spec section 74) — every write is an
explicit-allowlist `Serializer`; an unrecognized key is silently
dropped by DRF before `services.py` ever sees it, verified by test.

## React Frontend (Phases 26-32)

```text
frontend/          -- a separate Vite project; the Django backend above is untouched
  src/app/         -- router + providers (Query, Tenant/RBAC bootstrap)
  src/auth/        -- session (access token in memory, refresh via HttpOnly cookie)
  src/permissions/ -- useCan()/<Can> reading GET /tenants/current/'s own permission list
  src/api/         -- one axios client + one typed service file per resource group
  src/components/  -- ui/ (design system), tables/ (DataTable), layout/, patterns/
  src/features/    -- one folder per business module
```

Full documentation lives in **`docs/frontend/`** (start at
`FRONTEND_ARCHITECTURE.md`) — this section covers only the
architecturally significant decisions.

**No Phase 25 exists in this repository's history** — this phase's own
spec refers to "the centralized API layer created in Phase 25," which
was never delivered as a separate phase. Rather than inventing one, the
frontend treats the real, already-versioned backend contract
(`config/api/v1/urls.py`, all 24 apps) as that centralized API and
consumes it directly — surfaced to the user before implementation began.

**Phase 26 shipped as a foundation + core vertical slice, not sixteen
modules at full depth in one pass** — agreed with the user up front,
since attempting full production depth across every module in a single
delivery is roughly the size of the entire 24-phase backend. Full depth
at that point: Dashboard, Products, Inventory, Settings, and POS.
**Phases 27-32 then brought every remaining module up to that same
full depth**, one logical group at a time, exactly the way the backend
itself was built:

- **27 — Order-to-Cash:** Sales Orders (create, line management, the
  real confirm/cancel/close transitions), Fulfillment, Returns (full
  submit/approve/reject/receive/complete lifecycle), Payments
  (process/refund/cancel, a transaction ledger, Methods/Providers admin).
- **28 — Procure-to-Pay:** Purchase Orders (the real submit/approve/
  send/cancel/close transitions), Goods Receipts, Suppliers (contacts/
  addresses/products, the 4-state activate/deactivate/suspend/archive
  lifecycle).
- **29 — Customers, Loyalty, Promotions:** full Customer profiles
  (addresses, duplicate-check, the same 4-state lifecycle), Loyalty
  (accounts/programs/tiers, points adjust/redeem), Promotions (coupons,
  usage, the activate/pause/archive lifecycle).
- **30 — Employees, Expenses, Accounting:** full Employee records
  (addresses/emergency contacts/documents/compensation, terminate/
  resign/retire), Expenses (the real submit→approve/reject→pay
  lifecycle, recurring templates), Accounting (Chart of Accounts,
  Journal Entries with a live debit/credit balance check, Fiscal Years,
  all four financial reports).
- **31 — Reports Center, Documents, Notifications:** every one of
  apps.reports's ~45 endpoints reachable (Sales/Inventory/Purchases/
  Customers/Financial each with real sub-report tabs, the rest under
  one shared generic renderer), Document storage-usage + manual
  generation, Notification preferences + Alert Rules admin + "open
  related record" navigation.
- **32 — Roles & Team, remaining gaps, performance:** a Roles &
  Permissions admin (the Phase 04 role-builder UI the backend always
  supported), Branches/Warehouses given real create/edit forms
  (previously read-only or missing entirely), and route-level
  code-splitting (the main JS chunk dropped from ~574kB to ~198kB).

E-commerce Orders remains an honest empty state throughout — Phase 24's
own inspection found no order-sync engine behind `Store`/
`StoreAPICredential`, so there is no backend endpoint to build a real
page against.

**One API client, one token strategy, matching the backend's own
security design exactly** — the access token lives in memory only
(never `localStorage`), the refresh token is the backend's own HttpOnly
cookie the browser attaches automatically (`withCredentials: true`), and
a single in-flight refresh is shared across every concurrent `401` so
five simultaneous requests never fire five refresh calls.

**Frontend permissions are UX only, restated with a live consequence**
— `GET /tenants/current/` (Phase 04's own one-call RBAC bootstrap) is
the ONLY source `useCan()`/`<Can>` ever read from; every mutating
endpoint still re-checks the same permission server-side regardless of
what the UI shows.

**Six real frontend/backend contract mismatches were found and fixed by
verifying live against the running backend** rather than trusting
serializer source alone (see Development Rule 80 and
`docs/frontend/API_INTEGRATION.md`'s own "Bugs found" section) — among
them, `User.id` is a UUID sourced from `public_id`, not the plain
integer first assumed, and three different endpoints each wrap their
response differently (`SuccessEnvelope`, a bare array, or a named
sub-key) in ways that only differ from each other for reasons specific
to that one endpoint's own history.

**A second wire-shape bug, found the same way, in Phase 31** —
`common.mixins.SuccessEnvelopeMixin` wraps a plain dict response but
never a bare list, so apps.reports's ~45 endpoints each had to be
individually checked against their own selector's actual `return {...}`
vs `return [...]` rather than inferred from a neighboring endpoint's
shape. That check caught an already-shipped bug: the Dashboard's
"Recent Activity" widget called `.map()` on what the backend actually
returns as a dict of five separately-shaped lists
(`recent_sales`/`recent_returns`/`recent_purchases`/`recent_payments`/
`recent_expenses`), which throws the moment the endpoint returns real
data. Fixed with a correctly-typed `RecentActivityFeed` and a
`flattenRecentActivity()` normalizer.

**Two small, additive backend configuration fixes — no app code
touched** — `CORS_ALLOWED_ORIGINS` didn't include Vite's dev port, and
`CORS_ALLOW_HEADERS` didn't know about this project's own `X-Tenant-ID`
header, which silently blocks every cross-origin tenant-scoped request
at the browser's preflight stage no matter how correct the origin
allow-list is (Development Rule 81).

**21 tests passing** (`vitest`, `npm test` from `frontend/`) covering
the format/status/error utilities and — the one that matters for
security — that `<Can>` fails closed for any unrecognized permission
code. Route-level and full-workflow test coverage is documented as a
deliberate next increment in `docs/frontend/TESTING.md`, not guessed at
here. Every one of the six phases' production build (`npm run build`)
and lint (`oxlint`) ran clean before that phase's own commit — as of
Phase 32, the app is route-level code-split (main chunk ~198kB gzip
53kB, every page its own 2-18kB chunk fetched on demand) with zero
outstanding build or lint warnings beyond a handful of pre-existing,
non-blocking style notes tracked since Phase 26.

## Docker

```bash
docker compose up --build
```

This starts:
- `db` — PostgreSQL 16, with a named volume for persistence
- `web` — Django dev server on `http://localhost:8000`, built with
  `requirements/development.txt`

The `Dockerfile` itself defaults to `requirements/production.txt` and
runs `gunicorn` — that's what a production image build uses;
`docker-compose.yml` overrides both for local development.

Redis and Celery are deliberately not part of this stack yet — they're
added when a later phase introduces something that actually needs a
queue or background jobs.

## Development Rules

These apply to every phase, not just this one:

1. The backend is the single source of truth. Frontends never talk to
   PostgreSQL directly.
2. Never trust client-supplied data; validate and authorize everything
   server-side.
3. Never hard-code secrets (keys, passwords, credentials) — environment
   variables only.
4. No SQLite, ever, in this project.
5. `apps/` holds business domains only — one Django app per domain,
   added in the phase that needs it. Don't pre-create empty app shells.
6. `common/` holds genuinely cross-cutting code only. Business logic
   belongs in its own app, not here.
7. Every list endpoint paginates via
   `common.pagination.pagination.StandardResultsSetPagination` (the
   project default) unless there's a specific reason not to.
8. Every error response goes through the centralized exception handler —
   don't hand-roll error JSON in a view.
9. Production settings (`config/settings/production.py`) must stay at
   least as strict as they are today; loosen only with a documented
   reason.
10. Don't hard-code assumptions that don't hold across retail verticals:
    one branch, one product type, one currency, one country, one
    language. Configuration, not code, should express those differences.
11. Every future tenant-owned model inherits
    `apps.tenants.models.TenantOwnedModel` and is accessed through
    `apps.tenants.mixins.TenantScopedQuerySetMixin` in its views. Never
    write a business-data queryset that isn't scoped to `request.tenant`.
12. Never trust a client-supplied tenant/user/owner identifier as proof
    of authorization — `apps.tenants.context.resolve_tenant_context()` is
    the only code path allowed to decide "which tenant is this request
    allowed to act as".
13. A global uniqueness constraint on a tenant-owned model's natural key
    (SKU, invoice number, ...) is almost always wrong — scope it to
    `(tenant, <natural key>)` instead.
14. Never reference `django.contrib.auth.models.User` or hardcode
    `"auth.User"` — always `settings.AUTH_USER_MODEL` / `get_user_model()`.
15. A refresh token is never returned in a JSON response body — see
    `apps/accounts/cookies.py`. Don't add an endpoint that does.
16. Any security-sensitive, multi-step operation (password reset, tenant
    creation, ...) belongs in a service (`AuthService`, `TenantService`,
    `RoleService`), not inline in a view.
17. Never check `if user.role == "..."` / compare a role name directly
    to authorize an action — always
    `apps.roles.engine.has_permission(user, tenant, "module.resource.action")`
    or the `HasRBACPermission("...")` DRF permission. Role names can be
    renamed or added to; permission codes are the stable contract.
18. A permission code, once used anywhere in code, is never renamed —
    add a new one instead. `Permission.code` is derived and immutable
    for the same reason.
19. A tenant-created custom role can never include a `platform.*`
    permission, and the `STORE_OWNER` role can only ever be
    granted/revoked by someone who already holds it — both enforced in
    `RoleService`, not just at the API layer. Don't add a second code
    path that assigns roles without these checks.
20. Don't add a second "business" concept — `BusinessProfile` extends
    `Tenant` (1:1), it never duplicates fields Tenant already has
    (name, email, phone, logo, country, timezone, currency, language,
    status). New Tenant-identity fields go on `Tenant`; new
    business-registration/address fields go on `BusinessProfile`.
21. A future tenant-owned model reached through `BusinessProfile`
    (Branch, Warehouse, and whatever comes after) inherits
    `apps.businesses.models.BusinessOwnedModel`, not
    `apps.tenants.models.TenantOwnedModel` directly — see
    [Business Structure](#business-structure-phase-05) for why a second,
    independent `tenant` FK at that level would be redundant and risk
    disagreeing with the one true path through `business.tenant`.
22. A branch/warehouse/product `code`, `sku`, `slug`, or `barcode`
    uniqueness check must be explicit in the service for anything the
    *client* supplies, not left to `full_clean()` alone — Django's
    Python-level unique validation doesn't reliably cover the
    expression-based `UniqueConstraint(Lower(...), ...)` this project
    relies on for case-insensitive uniqueness. The DB constraint is
    still the real guarantee; the explicit check is what turns a real
    duplicate into a clean 400 instead of an unhandled 500. This bug has
    recurred twice (Phase 05's branch/warehouse code, Phase 06's product
    barcode) — check for it explicitly whenever a new
    `UniqueConstraint(Lower(...), ...)` is added anywhere.
23. No industry-specific column or model ever goes on `Product`
    (or anywhere else) — `size`, `color`, `RAM`, `expiry_date`, and
    everything like them belong in `AttributeDefinition` +
    `ProductAttributeValue` (Phase 06), never as a schema change.
24. `Product.status` is the only lifecycle field — no parallel
    `is_active` boolean. Status changes only through
    `ProductService.transition_status()` (or its `activate_product`/
    `deactivate_product`/`archive_product` wrappers), never a bare field
    edit — see the `VALID_STATUS_TRANSITIONS` allow-list.
25. Cost-price-style sensitive fields get their own RBAC permission
    (`products.product_cost.view`) checked inside the serializer's
    `to_representation()`, not a second serializer class — one gating
    point covers list and retrieve alike. Follow this pattern for the
    next sensitive field a future module introduces.
26. A model reached through `Product` (`ProductVariant` and whatever
    comes after) inherits `apps.products.models.base.ProductOwnedModel`,
    not `TenantOwnedModel` directly — see
    [Product Variants](#product-variants-phase-07) for why a second,
    independent `tenant` FK at that level would risk disagreeing with
    the one true path through `product.tenant`. If the abstract base's
    generic `related_name="%(class)ss"` doesn't match a name already
    used elsewhere in the codebase (it won't, usually — check first),
    redeclare the FK explicitly rather than let a silent mismatch become
    an `AttributeError` regression, the way `ProductVariant.product`
    does with `related_name="variants"`.
27. A client-supplied natural key shared across more than one model
    (SKU/barcode across `Product` and `ProductVariant`) gets ONE shared
    uniqueness-check module (`apps/products/services/identifiers.py`),
    never two independent per-model checks that could silently drift
    out of sync with each other.
28. A combination/composite-uniqueness rule (variant attribute sets,
    or anything like it) should be normalized into one deterministic,
    internal-only signature field before comparison — never compared as
    raw, order-sensitive rows. See `compute_combination_signature()`.
29. Every inventory-affecting operation (opening stock, receiving,
    adjustment, transfer, reservation, count finalization) goes through
    `apps/inventory/services/` and posts a `StockMovement` in the same
    transaction as the balance update — never a bare
    `InventoryBalance.save()` from a view or serializer. A serializer in
    this app never accepts `on_hand_quantity`/`reserved_quantity`
    directly from a client.
30. A `StockMovement` is never updated or deleted once created — the
    model's own `save()`/`delete()` refuse it unconditionally. Correct a
    mistake with a new, compensating movement, never an edit.
31. A model spanning two independent ownership chains at once (like
    `InventoryBalance`: warehouse's business.tenant AND item's
    product.tenant) must validate BOTH agree explicitly — it should not
    naively inherit just one of `TenantOwnedModel`/`BusinessOwnedModel`/
    `ProductOwnedModel`, which can only express a single chain.
32. Any balance mutation that reads-then-writes a quantity must lock the
    row first (`select_for_update()`) inside a `transaction.atomic()`
    block — see `apps/inventory/services/stock.py:get_or_create_balance()`
    for the pattern every future quantity-mutating service should follow.
33. A cross-cutting validator with zero model-specific coupling
    (`validate_quantity_precision`, keyed only on `Decimal` + `Unit`)
    belongs in `common/validators/`, not inside whichever app happened
    to write it first — promote it the moment a second app needs the
    identical rule, and leave a re-export shim behind so the original
    app's imports/tests never need to change (see
    `apps/inventory/validators.py`).
34. `full_clean()`'s field validators (`MinValueValidator`, etc.) raise
    Django's own `ValidationError`, which only becomes a clean 400
    through the DRF/HTTP exception handler — a direct Python caller
    (including this project's own service-level tests) sees the wrong
    exception type. Any numeric/positivity constraint a service already
    knows about needs its own explicit `ApplicationError` pre-check
    ahead of `full_clean()`, the same as every `UniqueConstraint`
    already gets (Development Rule 22) — don't rely on `full_clean()`
    alone for anything a direct caller might trigger.
35. A model spanning two independent relations where EITHER side could
    plausibly "own" it (`SupplierProduct`: `Supplier` and `Product`;
    Phase 08's `StockTransfer`/`StockReservation`: two `Warehouse`s)
    inherits `TenantOwnedModel` directly, with its own `tenant` field
    validated against both relations explicitly — never assumed from
    one FK alone (extends Development Rule 31 to a second recurring
    shape of the same underlying problem).
36. A human-readable sequential document number (PO number, receipt
    number, invoice number, ...) is never generated with
    `count() + 1` — two concurrent requests can read the same count
    before either inserts. Lock a dedicated per-tenant counter row with
    `select_for_update()` inside `transaction.atomic()` instead
    (`apps/purchasing/models/numbering.py`'s `DocumentSequence` +
    `services/numbering.py`), and prove it with a real multi-threaded
    test, not just a single-threaded assertion.
37. When one module's document (`PurchaseOrderLine`) captures a
    commercial fact from another module's live, mutable record
    (`SupplierProduct.unit_cost`), copy the value in at creation time —
    never store a live reference and read it later. A historical
    document must never change because unrelated master data changed
    afterward (Phase 10 spec section 11; the same principle
    `ProductVariant`'s price-inheritance fields deliberately do NOT
    follow, since those exist specifically to track the parent live —
    know which behavior a given nullable/copied field needs, and say so
    in its docstring).
38. A multi-step lifecycle where some states are reached by explicit
    user action and others are computed purely from other data (a PO's
    `PARTIALLY_RECEIVED`/`RECEIVED`, derived from line quantities) needs
    TWO separate transition mechanisms, not one shared state machine —
    the set of values a user-facing action can move a record TO should
    never include a value only a computed side effect produces, or a
    client could set it directly and desynchronize it from the data
    it's supposed to reflect.
39. Before building a reversal/undo workflow for an operation that
    already posted an immutable ledger entry (Development Rule 30),
    check whether a real compensating-transaction design actually
    exists yet. If it doesn't, don't invent one under time pressure —
    explicitly forbid the reversal for now (a clear `ApplicationError`,
    not a silent no-op), document why, and flag it as a decision for a
    later phase (Phase 10's goods-receipt cancellation is the reference
    example).
40. When a spec's own suggested field list conflicts with the actual
    lifecycle a later section of the SAME spec describes in detail
    (Customer's suggested `status` + `is_active` fields vs. section 49's
    explicit, closed transition table), the detailed behavioral
    description wins — implement exactly what's described, not
    everything that's merely listed, and note the field you deliberately
    left out.
41. A resource's LIST response and its DETAIL response are allowed to
    have genuinely different shapes (not just a permission-gated subset
    of one shared shape) when a spec explicitly asks for list responses
    to stay lean independent of permission (Customer, Phase 11 — no
    prior phase's spec drew this particular line). Don't force every
    resource through the "one serializer, gate a field" mold once a spec
    asks for something that mold can't express.
42. A field-level permission that gates WRITE access (not just read
    visibility) can't be expressed inside a plain serializer — check it
    explicitly in the view before calling the service, the same way
    `CustomerViewSet.partial_update()` rejects a `notes` field in the
    payload for a caller without `customers.notes.update`, even though
    they hold the general `customers.customer.update` permission.
43. A lightweight, dependency-free normalizer (`normalize_phone()`)
    belongs in the SAME module/app as its only real consumer
    (duplicate detection) until a second consumer actually needs it —
    unlike `validate_quantity_precision`, which was promoted to
    `common/` the moment a SECOND app needed the identical rule
    (Development Rule 33). Don't promote code preemptively; promote it
    when the second real use case actually arrives.
44. A domain-relevant capability an EARLIER phase's app is missing (a
    new movement type + service function like `sell_stock()`, a partial-
    release path a reservation mechanism didn't have yet) is added TO
    that earlier app, as a backward-compatible extension, when a LATER
    phase genuinely needs it — never reimplemented inside the later
    phase's own app just to avoid touching old code. Existing callers
    that never pass the new parameter must behave exactly as before
    (Phase 12's `release_reservation(quantity=None)` is the reference
    example) — extend the contract, don't replace it.
45. A field with a `CHECK (... > 0)` constraint that represents a FIXED,
    original quantity (a reservation's own `quantity`) is never mutated
    down to represent "how much is left" — add a SEPARATE
    `released_quantity`/consumed-so-far field instead, and derive the
    remaining amount as a property. Reusing one field for both "the
    original commitment" and "the current remainder" either breaks the
    constraint or silently changes what the column has always meant.
46. A workflow layer built OVER an already-complete lower layer (POS
    over Sales, the same shape a future E-commerce checkout or Returns
    intake will also be in) should orchestrate that layer's own
    services in sequence, never reimplement or shortcut any step of
    them — even when the orchestration itself makes ONE new, genuinely
    layer-specific decision (POS auto-fulfills immediately; a future
    channel might not). Draw the line precisely there: the new
    decision lives in the orchestrating layer, everything downstream of
    it stays exactly Phase N's own code, unmodified.
47. A model's lifecycle field is allowed to move backward — the ONE
    exception to every other status field in this project being
    one-way-only — when the real-world action it represents is
    genuinely reversible on its face ("hold" / "resume" a cart, not
    "cancel" / "uncancel" an order). Name the two states so the
    reversibility reads as obviously intentional (`DRAFT`/`HELD`, not
    e.g. `ACTIVE`/`INACTIVE` reused for a different axis), and say so
    explicitly in the model's docstring — a reviewer's default
    assumption in this codebase is one-way, so the exception needs to
    announce itself.
48. An immutable-ledger row that must still transition ONCE from a
    provisional to a decided state (`PaymentTransaction`: PENDING →
    SUCCESS/FAILED/CANCELLED) is a different shape from a row that's
    immutable from the moment of creation (`StockMovement`/
    `CashMovement`, Rule 30) — its `save()` guard allows exactly one
    status/amount/currency decision, then refuses any further change;
    its `delete()` still refuses unconditionally like every other
    ledger row. Model this distinction explicitly rather than forcing
    every ledger row into the same single "never touch it again" shape.
49. A provider/adapter integration a phase can't fully build yet (no
    real payment gateway exists) gets a clean abstract interface plus
    ONE mock implementation that satisfies it completely — including a
    security-sensitive method (`verify_webhook_signature`) returning
    the SAFE failure value (`False`), never a plausible-looking success
    stand-in. A future real implementation is thereby forced to
    actually implement the check rather than silently trusting a
    copy-pasted mock.
50. A refund is a same-type ledger row with an opposite type flag
    referencing the original (`PaymentTransaction(transaction_type=
    REFUND, refund_of=...)`), never a separate `Refund` model —
    identical numbering, validation, and immutability machinery apply
    to both directions of money movement, and "how much has been
    refunded" is an aggregate over the same table, not a second table
    to keep in sync.

51. A follow-on document that only ever REFERENCES an already-frozen
    line from an earlier phase (`SalesReturnLine` -> `SalesOrderLine`,
    once that line's parent has left `DRAFT`) does not need its own
    re-snapshot of that line's commercial fields — Development Rule 37
    protects against reading LIVE, still-mutable master data, not
    against reading a document that is already, independently,
    immutable. Reference it directly and compute derived values (a
    proportional refund amount) from its existing frozen fields.
52. A quantity that must never be double-claimed across multiple,
    independently-created follow-on documents (a `SalesReturnLine`
    against a `SalesOrderLine`, mirroring `StockReservation`'s own
    reserve/release shape) claims its share on the SOURCE row
    immediately, under a lock, at the moment the follow-on line is
    created — not deferred to a later lifecycle step — and releases
    that exact claim back if the follow-on document is later rejected
    or cancelled before its point of no return. Deferring the claim to
    a later step leaves a window where two concurrent follow-on
    documents can each pass validation against the same unclaimed
    remainder.

53. A tenant-scoped DOCUMENT that spans an OPTIONAL branch/warehouse
    refinement (`Expense`) needs a real, mandatory `business` FK to
    validate that refinement against ("branch.business must equal
    expense.business") — genuinely different from every other tenant
    document (Product, Supplier, PurchaseOrder, SalesOrder, Payment,
    SalesReturn) that rejects a `business` FK because a
    `BusinessProfile` is optional, deferred registration paperwork
    those documents never need to check anything against. `Branch`/
    `Warehouse` are already `BusinessOwnedModel` themselves — you
    cannot reference one at all without a `BusinessProfile` existing —
    so requiring `business` here adds no real onboarding friction the
    branch/warehouse fields didn't already impose.
54. A permission that overrides a normally-forbidden self-action (a
    creator approving their own submitted record) is its OWN,
    separately-grantable permission code (`expenses.expense.approve_own`,
    distinct from `.approve`), checked in the SERVICE layer via the
    RBAC engine — never a hard-coded role-name check
    (`if role == "OWNER"`) and never silently folded into the ordinary
    action's own permission (which would let every approver
    self-approve by default, the exact unsafe behavior the policy
    exists to prevent).
55. A cross-cutting, purely computational helper (`add_months()`) is
    promoted to `common/` the moment a SECOND app needs the identical
    rule (Development Rule 33, applied again) — `apps.accounting`'s own
    fiscal-period generation needed EXACTLY the month-math
    `apps.expenses`'s Phase 16 recurring-schedule already had, so it
    moved to `common/utilities/dates.py` rather than being copy-pasted
    a second time, with the original call site re-exporting it under
    its old private name so existing tests naming that private helper
    directly keep passing unchanged.
56. A later phase that must react to an earlier phase's operational
    events (accounting posting on a payment/expense/sale/purchase/
    return) does so via a DECOUPLED listener (a Django signal receiver
    living entirely in the LATER phase's own app), never by editing the
    earlier phase's service files to call into the later one. The
    earlier app stays completely unaware the later one exists; the
    later app's own idempotent design (checking `source_type`+
    `source_id` before acting) makes firing unconditionally on every
    save both simple and safe, with no need to detect "did the field I
    care about just change."
57. A reversal/correction journal for an immutable, already-decided
    record is a brand-new row with every signed value inverted, applied
    on TOP of history, never an edit to the original — and both the
    original AND its correction stay counted in every downstream
    aggregate/report going forward. Excluding the original because it
    was "corrected" while still counting its correction's own opposite
    effect corrupts the total; the two are a matched pair that must
    always be read together.
58. A DB-vs-application-input type mismatch (a service comparing a
    freshly-loaded model instance's `date`/`Decimal`/etc. field against
    a raw value a caller passed straight through from a serializer or a
    test, e.g. an ISO date STRING) is normalized explicitly at the top
    of the service (`models.DateField().to_python(value)`, or the
    equivalent for the type in question) before any comparison — never
    assumed to already be the right Python type just because "the model
    field will coerce it later." The comparison happens BEFORE that
    later coercion point, so it must do its own.
59. A workforce/HR identity model (`Employee`) is kept structurally
    separate from the platform login it may optionally reference
    (`User`) and from the RBAC role that governs permissions — linking/
    unlinking goes through its own narrow service pair that touches
    ONLY the identity model's own FK, never creating, deleting, or
    reassigning roles on the referenced account. A person's employment
    ending is an HR fact, not a security event; if revoking access on
    termination is ever desired, that is a DELIBERATE, SEPARATE action
    through the existing accounts/RBAC system, never an automatic side
    effect of an HR status change.
60. When a model's own lifecycle has a fixed, small set of states a
    service ever transitions it into, a second, independently-settable
    `is_active` boolean alongside it is redundant — NOT added — the
    moment "is this currently active" reduces to a single `status ==
    X` check (`Promotion`, mirroring `Product`/`Customer`/`Category`/
    `Brand`'s own precedent). A second boolean earns its place only when
    it answers a genuinely separate question multiple distinct services
    must independently keep in sync (`Employee.is_active`, kept by 5
    different lifecycle transitions) — never as a blanket default.
61. A lifecycle enum may include a value NO SERVICE EVER WRITES, that is
    still fully reachable as a COMPUTED, read-only property derived live
    from other stored fields (`Promotion.computed_status` returning
    `SCHEDULED`/`EXPIRED` from `start_at`/`end_at` at read time) — a
    variant of the "defined but unreachable" pattern (Development Rule:
    `EmploymentStatus.ON_LEAVE`, `PaymentStatus.OVERPAID`) where the
    value is reachable, just never as a persisted write. This avoids a
    cron job/scheduled task existing solely to flip a status the instant
    a time window opens or closes — the eligibility QUERY itself already
    encodes the same condition.
62. A later phase's checkout/orchestration entry point (an earlier
    phase's own service, e.g. `checkout_pos_cart()`) may gain ADDITIONAL
    OPTIONAL parameters from a later phase (Phase 14's `tenders=`, now
    Phase 19's `coupon_code=`) without that being a violation of "don't
    edit an earlier phase's files" — the violation that rule actually
    guards against is reimplementing or duplicating the earlier phase's
    OWN business logic elsewhere, not additively wiring one more already-
    isolated service through the one legitimate orchestration seam that
    already exists for exactly this purpose.
63. When two independent later-phase apps each want to react to the
    same earlier-phase event via their own decoupled signal
    (Development Rule 56) — e.g. Phase 19's promotion discount and
    Phase 20's loyalty earning both reacting to `SalesOrder` reaching
    CONFIRMED — prefer keeping their effects on DISJOINT fields/
    concerns (promotion writes `discount_amount`, loyalty only READS
    already-frozen line fields and writes its OWN app's ledger) over
    having either signal depend on execution order relative to the
    other. Two signals racing to rewrite the SAME field is the failure
    mode to design away from, not to resolve via connection ordering.
64. A financially-sensitive engine (Loyalty, mirroring Promotions)
    computes and validates a VALUE (a redemption's currency amount, a
    discount) but does not necessarily have to be the one place that
    value gets APPLIED to a total — when applying it would require
    interacting with another already-independent confirm-time signal
    (Phase 19's own), it is a legitimate, documented simplification to
    hand the computed, validated value back to the caller and let it
    flow through an EXISTING, already-permission-gated mutation path
    (Phase 12/13's own manual `discount_amount`) instead of building a
    second automatic total-rewriting mechanism.
65. A minimal point/quantity "lot" allocation (oldest-first FIFO) can be
    derived by REPLAYING an existing immutable ledger in chronological
    order rather than maintaining a separate, independently-writable
    "remaining" table/column per lot — the replay is self-consistent by
    construction (a past consuming transaction is itself part of what
    gets replayed), so there is nothing that can drift from the ledger
    the way a second stored quantity could.
66. A reporting/analytics layer built over N prior phases' data can be,
    and should be, an app with NO models of its own — every "report" is
    a pure function of data other apps already own, so persisting
    anything here would immediately become a second, competing copy of
    a number that already exists elsewhere. The only thing such an app
    legitimately owns is ITS OWN query/aggregation code and (later)
    genuinely new state like saved report preferences — never a cached
    or duplicated copy of another app's totals.
67. When a reporting layer wraps an earlier phase's own service function
    that returns raw model instances embedded in its result (fine for
    that phase's own Python-to-Python callers), the wrapping layer's
    entire job is to serialize those instances into a JSON-safe shape
    (id/code/name) — never to recompute the values those instances carry
    fields for. Discovering this gap (a `TypeError: Object of type
    Account is not JSON serializable`) via live testing before writing
    any automated test for it, and fixing it at the serialization
    boundary rather than the calculation, is the correct fix.
68. A query parameter name is not free to choose arbitrarily when a
    framework already reserves it for its own purpose — DRF's
    `URL_FORMAT_OVERRIDE` defaults to `format`, so a project's own
    "give me this report as CSV" toggle must use a different name
    (`export`) or the framework's own content-negotiation layer will
    reject the request before the view code ever runs, regardless of
    how correct that view code is.
69. A sensitive, cross-cutting slice of an otherwise-shared endpoint's
    response (the profit/margin/receivables section of a dashboard
    every role can otherwise see) is gated by checking a SEPARATE
    permission inline in the view (`has_permission(user, tenant, "...
    .advanced.view")`) and conditionally including that slice in the
    response dict — never by branching on a role name, and never by
    building a second, separate endpoint for the same data.
70. A later phase that needs "who holds permission X in this tenant" —
    the REVERSE of an earlier phase's own `has_permission(user, tenant,
    code)` — adds that reverse-lookup function directly to the earlier
    phase's own engine module (`apps.roles.engine.
    users_with_permission`), purely additively, rather than
    re-implementing RBAC role/membership resolution a second time inside
    the new app. This is the same treatment `seed_rbac.py`'s catalog
    already receives every single phase (extended, never forked) —
    "reuse existing systems" applies to a phase's CODE, not only its
    data.
71. Deduplicating a repeatable event needs two DIFFERENT mechanisms
    depending on its shape, and picking the wrong one is a real bug, not
    a style choice: a CONTINUOUS CONDITION this app can also
    affirmatively resolve (stock is low, an approval is pending) uses a
    dedup key scoped to "while ACTIVE only" (a partial unique index), so
    resolving it (manually or automatically) genuinely reopens the door
    to a future new alert; a ONE-SHOT event or a RECURRING-BUT-THROTTLED
    reminder that nothing ever explicitly resolves (a payment failing, a
    promotion ending soon reminded once a day) needs an UNCONDITIONAL
    unique idempotency key that embeds its own time bucket — using the
    "while ACTIVE only" kind for this second shape would silently notify
    exactly once, ever, since nothing would ever move that row out of
    ACTIVE to let a later occurrence back in.
72. Per-recipient fan-out of a single underlying event (one `Notification`
    row created per qualifying user) means "acknowledge/dismiss/resolve"
    has two possible meanings — closing MY OWN copy, or closing the
    underlying condition for EVERYONE who was notified about it. Absent
    a spec requirement to reconcile them, the correct default is: manual
    actions by a specific recipient only ever touch THAT recipient's own
    row (an inbox is personal, like email), while only an AUTOMATIC
    resolution (the real-world condition clearing, detected by the
    system itself) is allowed to close every recipient's copy at once —
    building a shared "read/dismissed-by-N-viewers" join table for a
    system that already has real per-recipient rows would be solving a
    problem this data model doesn't have.
73. When a role's own blanket permission grant (e.g. `STORE_OWNER` holds
    every non-platform permission) would make that role technically
    "correct" to notify about nearly everything, the fix is never a
    role-name exception carved into the recipient-resolution code (that
    would violate "RBAC only, never hard-coded roles" for the sake of
    notification volume). The fix is to make sure the AFFECTED user
    already has a self-service way to quiet a specific notification type
    they don't want (a per-type preference toggle) — pushing the
    "don't spam me" decision to the person being spammed, who alone
    knows whether they actually consider it spam, rather than the
    system silently deciding on a role's behalf.
74. When an earlier phase's own model already has a "this record has a
    file" field but explicitly deferred REAL upload handling to a named
    future phase (`ProductImage.image_url`/`ExpenseAttachment.file_url`/
    `EmployeeDocument.file_url`'s own Phase 06/16/18 docstrings each say
    so), that later phase does not replace the field or migrate existing
    rows onto a new mechanism — it adds an OPTIONAL, additional field
    (here, `file`) alongside the original, enforced to be mutually
    exclusive with it via a `CheckConstraint`, so both the legacy path
    and the new one produce a row of the identical shape indefinitely.
    Serializers read back through the field that's actually set (a
    `resolved_url`-style property/`to_representation` override) so every
    existing caller keeps working whether a row was created the old way
    or the new way.
75. A later phase adding a NEW capability to several already-complete,
    already-tested earlier-phase models (here: real file upload for
    `ProductImage`/`ProductVariantImage`/`ExpenseAttachment`/
    `EmployeeDocument`) does not have to wire the full service+view
    layer for all of them in one pass to be honestly "done" — extending
    the SCHEMA identically across all four (so none of them is a second-
    class citizen going forward) while wiring the service/view layer
    only for the one(s) with the clearest immediate payoff, and
    explicitly documenting the rest as deliberate, schema-ready future
    work, is a legitimate scope decision as long as it's stated plainly
    rather than left to be discovered.
76. A storage/media subsystem needs at least TWO isolated roots
    (public vs private), never one bucket/directory with per-object
    visibility flags layered on top — a flag can be set wrong; a
    filesystem path that is never wired into any URL pattern at all
    cannot leak no matter what any row's metadata says. The private root
    should be structurally unreachable (no urlpattern, ever) rather than
    merely access-controlled at the application layer, so a bug in the
    authorization check can narrow what a request can do but can never
    turn "not servable at all" into "servable."
77. A settings/configuration module's OWN job is never to duplicate an
    earlier phase's model — it is to READ or extend one, and only ever
    define a new field/model for a concept that inspection genuinely
    found missing. When a whole SCOPE the spec asks for (Tax rates,
    Accounting configuration, Notification preferences) turns out to
    already be fully owned by an earlier phase — or, for tax rates, to
    require an engine that doesn't exist anywhere in the project yet —
    the correct output is a documentation file explaining exactly what
    was found and why nothing new was built, not a parallel model that
    would give two different answers to the same question depending on
    which one a caller happened to read.
78. A tenant-configurable STRING that an earlier phase's numbering
    system prepends to every generated number (a prefix) can be made
    safely overridable after the fact, retroactively, with no migration
    risk, PROVIDED the underlying sequential counter is keyed by
    something OTHER than that string (here, `document_type`) — changing
    the prefix then only affects text prepended to numbers issued AFTER
    the change; every already-issued number, prefix and all, is
    completely undisturbed. This is a general test worth applying before
    exposing ANY "cosmetic" setting as configurable: does changing it
    retroactively alter how an already-persisted value would be
    interpreted? If yes, protect it (Development Rule from spec section
    70); if no (as here), a plain permission + audit-log entry suffices.
79. A branch-level override for a business-wide setting does not need a
    parallel "override" table — a NULLABLE foreign key to the overridable
    scope (here, `branch`) on the SAME model, with two partial unique
    constraints (`branch IS NULL` = exactly one default row per business;
    `branch` set = exactly one row per branch), gives "business default,
    optionally overridden per branch" for free, with one resolver
    function (`resolve_pos_settings`/`resolve_document_settings`) as the
    single place that hierarchy is ever actually walked — never
    re-implemented at a call site, and trivially extendable to a THIRD
    level (warehouse, user) later without a schema change to the levels
    that already exist.
80. A frontend's assumed API wire shape must be verified against the REAL
    running backend, not inferred from serializer source alone — this
    project's own `SuccessEnvelopeMixin` wraps a plain dict response
    (even a trivial `{"count": n}`) but never a list, and one endpoint
    (`POS product search`) deliberately nests its payload under a named
    key specifically to avoid being mistaken for a paginated list. Phase
    26's own live verification pass (login → tenant context → every
    settings section → several list endpoints) caught six real
    frontend/backend contract mismatches that reading source code alone
    had missed, including a `User.id` assumed to be an integer when the
    serializer actually sources it from a UUID `public_id`.
81. Enabling a cross-origin frontend takes TWO settings, not one —
    `CORS_ALLOWED_ORIGINS` alone is not sufficient if the API expects any
    custom header (here, `X-Tenant-ID`): `django-cors-headers`' own
    default allow-list doesn't know about a project-specific header, so a
    real browser blocks the preflight before the request is ever sent,
    while every `curl`/Postman-style same-machine test (which never
    triggers a browser preflight) keeps working and hides the bug
    entirely. Both `CORS_ALLOWED_ORIGINS` and `CORS_ALLOW_HEADERS` must
    be checked together whenever a new frontend origin is added.

## Current Phase

**Phase 21 — Reports & Analytics** is complete (see the Phase 21 report
for full details: a read-only reporting layer with NO models of its own
over the 20 prior phases' data; business-timezone-aware period
resolution as the true foundation, with `None`-on-zero-denominator
growth/ratio/percentage helpers used everywhere; one single, reused
definition for Net Sales/Gross Profit/Margin %/AOV/Return Rate/
Inventory Turnover/CLV/Promotion ROI, documented in full in
`docs/reports/REPORT_DEFINITIONS.md`; thin, non-competing wrappers over
Phase 17's own P&L/Balance Sheet/Trial Balance/AR/AP services, with Cash
Flow/AR-AP-aging-by-due-date/tax-by-rate all honestly reported as
unavailable rather than approximated; inventory value/COGS reusing
`Product.cost_price`, the same official valuation input Phase 17 already
established; a documented inventory-aging approximation given
`StockMovement`'s lack of per-unit lot data; a `reports.advanced.view`
permission gating the dashboard's profit-sensitive slice, verified by
test to be invisible to a Cashier; CSV export requiring a separate
`.export` permission and running through the identical filtered
selector call as the JSON response, deliberately using `?export=csv`
rather than `?format=csv` to avoid colliding with DRF's own reserved
query parameter; and query-count-bounded, DB-aggregated selectors proven
under a 40-order dataset never to regress into N+1). No AI/ML analytics,
saved report preferences/scheduling, XLSX/PDF export, or per-branch
row-level RBAC scoping exist yet — Phase 21 built the reporting
foundation those future enhancements may extend.

**Phase 22 — Notifications & Alerts** is complete (see the Phase 22
report for full details: one `Notification` model backing both plain
notifications and alerts, alert-shaped derived from `notification_type`
rather than a stored boolean; a signal-driven event pipeline
(`NotificationEvent` -> `emit_event()` -> rule resolution -> RBAC
recipients -> per-recipient rows -> channels) with zero edits to any
observed app's own files, mirroring Loyalty/Promotions' own signal
precedent; two distinct, correctly-chosen deduplication mechanisms
(partial-unique `dedup_key` for resolvable conditions, day-bucketed
`source_event_id` for one-shot/recurring-throttled events); `AlertRule`
with relational fields for everything except its channel list, falling
back to a built-in default catalog when no tenant override exists;
`apps.roles.engine.users_with_permission` added purely additively as the
reverse of `has_permission`, so recipient resolution is RBAC-driven, not
role-name-driven, everywhere; a new `InAppChannel`/`EmailChannel`
(implemented) and `PushChannel` (interface-only stub) behind a common
`NotificationChannel` abstraction, with bounded email retries and
quiet-hours deferral, all delivery scheduled via `transaction.on_commit`
so an external provider failure can never break the business transaction
that triggered it; plain-function `tasks.py` + four management commands
in place of a task queue this project doesn't have, matching Loyalty's
own established precedent; live wiring across Inventory (low/out-of-
stock with correct auto-resolution), Sales (large sale/discount,
cancellation), Payments (failure/refund), Purchasing (approval/received/
cancelled), Expenses (approval/approved/rejected), Returns (approval/
high-value/refund-completed), Accounting (integrity check, a thin Phase
17 wrapper), Promotions (ending-soon/coupon-near-limit, periodic), and
Accounts (failed-login streak/password-changed security alerts,
self-notifying); self-scoped mailbox/preferences endpoints needing no
RBAC permission beyond tenant membership, with a fully RBAC-gated
`AlertRule` management API; category-based retention (180/365 days) with
a cleanup command. Customer-facing Loyalty notifications and every
`*_DUE`/`*_OVERDUE` financial type are catalog-only, documented and
data-justified (no customer inbox, no due-date field anywhere in this
ERP) rather than approximated; SMS/WhatsApp/real push delivery, a
tenant-configurable retention policy, and multi-language template
translations are not implemented — Phase 22 built the notification
foundation those future enhancements may extend.

**Phase 23 — Documents & File Management** is complete (see the Phase 23
report for full details: a `StorageBackend` abstraction
(`LocalStorageBackend` today, S3/R2-ready) over TWO structurally
isolated roots — `PUBLIC_MEDIA_ROOT` (served) and `PRIVATE_STORAGE_ROOT`
(never wired into any urlpattern anywhere in this project); `File`
(metadata only, real byte-signature + Pillow-verified validation,
SHA-256 checksums, server-generated UUID storage keys, never the client's
filename), `Document` (a business record with a `DocumentStatus`
lifecycle and a `DocumentFile` version history), and a generic,
allowlist-gated `Attachment` model for Supplier/Customer/PurchaseOrder/
GoodsReceipt/BusinessProfile documents — deliberately excluding Expense/
Employee, which keep their own Phase 16/18 attachment models, now
additively extended with an optional `file` FK sitting alongside their
existing `file_url`, exactly like `ProductImage`/`ProductVariantImage`
(Phase 06/07) were; a real multipart upload endpoint for product/variant
images (`POST /images/upload/`) alongside the unchanged legacy
`image_url` JSON path, both rendering identically to every existing
caller; thumbnail generation (Pillow, ≤300×300); PDF generation
(reportlab) for invoices/receipts/purchase orders/credit notes that
reads an already-confirmed source record's own already-computed totals
and reuses ITS OWN number (`order_number`/`po_number`/`return_number`) —
never a second calculation or a competing numbering sequence — generated
directly `FINAL` and never editable in place; per-business storage
quota locked under `select_for_update()`, proven under real concurrent
threads; soft-delete + a 7-day grace period for removed files, orphan
detection as a report (never an automatic delete), and immediate
expiration only for disposable `REPORT_DOCUMENT` exports. Signed URLs,
a real S3/R2 backend, DOCX/XLSX content generation, and full upload-path
wiring for Expense/Employee documents are prepared for but not built —
Phase 23 established the document/media foundation those future
enhancements may extend.

**Phase 24 — Settings & Business Configuration** is complete (see the
Phase 24 report for full details: a facade over `Tenant`/`BusinessProfile`
plus a new, deliberately minimal `BusinessSettings` at `/api/v1/settings/
business/`, never a fourth copy of business identity; a system-wide
`Currency` catalog (seeded, `Unit`/`PaymentMethod`'s own precedent)
`Tenant.currency` is validated against, with base-currency changes
blocked once real financial history exists and gated behind a new,
stricter `settings.setting.manage` permission; `TaxSettings` holding
only display/behavioral flags with NO tax-rate field, since no tax-rate
engine exists anywhere in this project (confirmed by inspection, the
same gap Phase 21's tax report already found); `SalesSettings`/
`PurchaseSettings` with discount/approval thresholds stored and
validated but deliberately NOT enforced, since no approval workflow
exists yet for either to hook into; `POSSettings`/`DocumentSettings`
with a genuine branch-override mechanism (a nullable `branch` FK + two
partial unique constraints) for the two scopes spec section 62 names
explicitly, resolved by one function per scope, never re-implemented at
a call site; `DocumentSettings` actually wired into Phase 23's own PDF
generators via a new optional parameter, verified to change real
generated PDF output while leaving Phase 23's entire test suite passing
unchanged; a tenant-configurable document-numbering PREFIX consulted
from Phase 10's own `next_document_number` (one additive lookup, every
existing caller across Sales/Purchasing/Expenses/Returns/Customers
picks it up automatically, verified live and under real concurrent
threads that a prefix change never renumbers or collides with an
already-issued number); new e-commerce scaffolding (`Store`,
globally-unique domains, sync-mode enums honestly labeled as having no
engine behind them yet; `StoreAPICredential`, a raw secret shown exactly
once and never persisted); `UserPreference` structurally separated from
every business-configuration model; and `Accounting Settings`/
`Notification Settings` deliberately NOT built at all — Phase 17 and
Phase 22 already fully own those scopes, documented rather than
duplicated. Signed exchange-rate/multi-currency accounting, a real
tax-rate engine, sales/purchase approval-workflow enforcement of the
thresholds this phase already stores, and e-commerce sync/publishing
engines are prepared for but not built — Phase 24 established the
configuration foundation those future enhancements may extend.

**Phase 26 — React ERP Frontend** is complete (see the Phase 26 report
for full details: a separate Vite/React/TypeScript project under
`frontend/`, consuming the real, already-versioned backend API directly
since no separate "Phase 25 API layer" exists in this repository's own
history; one axios client with in-memory access tokens and HttpOnly-
cookie refresh, matching the backend's own Phase 03 security design
exactly; `GET /tenants/current/` as the single RBAC bootstrap every
`useCan()`/`<Can>` check and permission-gated route reads from; a
professional shell (collapsible sidebar, global search, notification
bell, tenant/branch switchers) and a shared design system (`DataTable`,
`ResourceListPage`/`CatalogListPage`, forms, modals, toasts) so no
feature page hand-rolls its own table or button; full production depth
on Dashboard, Products, Inventory (including a complete stock-transfer
lifecycle), Settings (every Phase 24 section, branch overrides included),
and a real session-gated POS terminal, with every other module (Sales,
Purchases, Customers, Suppliers, Employees, Expenses, Accounting,
Returns, Documents, Notifications, Promotions, Loyalty) wired as a real,
paginated list/detail page against the actual backend rather than full
workflow UI — an honestly scoped vertical slice agreed with the user
up front rather than a shallow attempt at all sixteen modules at once;
E-commerce Orders left as an honest empty state since no order-sync
engine exists behind Phase 24's `Store` model yet; six real frontend/
backend contract mismatches found and fixed by verifying live against
the running backend rather than trusting serializer source alone
(`User.id` is a UUID, not an integer; three endpoints each wrap their
response differently); two small, additive backend CORS configuration
fixes (`CORS_ALLOWED_ORIGINS`, `CORS_ALLOW_HEADERS`) required purely to
let the two halves talk to each other in development, no app code
touched; 21 passing tests including the specific security property that
`<Can>` fails closed for an unrecognized permission code; and a clean
production build (`tsc -b && vite build`) with zero blocking lint
errors. Route-level/full-workflow automated test coverage, offline POS
support, and the remaining modules' bespoke workflow UI (approvals,
publishing/sync status, hold/resume sale) are prepared for but not
built — Phase 26 established the frontend foundation those future
enhancements may extend.

**Phases 27-32 — React Frontend, full depth** completed that
foundation (see the "React Frontend (Phases 26-32)" section above for
full details): every remaining module brought to the same full depth
as Phase 26's own Dashboard/Products/Inventory/Settings/POS slice, in
the same logical groups the backend itself was built in — Order-to-Cash
(Sales/Fulfillment/Returns/Payments), Procure-to-Pay (Purchasing/Goods
Receipts/Suppliers), Customers/Loyalty/Promotions, Employees/Expenses/
Accounting, the full Reports Center (~45 endpoints) plus Documents and
Notifications, and finally Roles & Permissions administration plus
Branches/Warehouses CRUD and route-level code-splitting. Two real,
already-shipped wire-shape bugs were found and fixed by verifying live
against the actual backend response shapes rather than trusting
serializer source alone (a UUID assumed to be an integer in Phase 26;
a dict-of-five-lists the Dashboard's own "Recent Activity" widget
assumed was a flat array, which would throw the moment it rendered real
data) — Development Rules 80-81 record the general lessons. Offline POS
support and full route-level/workflow automated test coverage remain
documented, deliberate next increments, not attempted here.

Do not start implementing later-phase modules against this foundation
without confirming the plan.

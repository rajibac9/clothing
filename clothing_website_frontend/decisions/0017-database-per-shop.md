# 0017: One PostgreSQL database per shop on one server

- Status: Proposed (design only; backend not changed)
- Date: 2026-12-20
- Deciders: founder ("a single large server with multiple databases, one database per clothing shop, so each shop can use its own instance"; "write the design only"), engineering
- When accepted, this replaces the last bullet of [BACKEND_UPGRADE.md §2.4](../BACKEND_UPGRADE.md) ("no DB per tenant") and the "DB-per-tenant topology" line in [docs/MASTER_PROMPT.md §10](../docs/MASTER_PROMPT.md). Until then those lines stay in force and the frontend keeps building against shared-DB tenancy.

## Context

### What the business wants
One big server runs the ERP for every shop. Each shop's data sits in its own
database. Each shop buys its own storefront (this repo, one deployment per
shop/domain). The pitch to a shop owner includes "your data is in your own
database, and it can move to your own server".

This repo never edits `../clothing/backend` (ADR 0012). This ADR is the design;
the work items are in [BACKEND_UPGRADE.md §3](../BACKEND_UPGRADE.md#p3-one-database-per-shop-adr-0017).

### What the backend does today (read on 2026-12-20, nothing run that writes)

| Area | Fact | Where |
|---|---|---|
| Database | One alias, `DATABASES["default"]`, PostgreSQL, `CONN_MAX_AGE` 60 s. No `DATABASE_ROUTERS` anywhere. Driver `psycopg2-binary==2.9.10` (so Django's built-in pool, which needs psycopg 3, is not available). | `config/settings/base.py:161-180`, `requirements/base.txt` |
| Tenancy model | Shared schema, row-level. Backend README calls it "strict application-level tenant isolation" and says it was meant to allow per-tenant databases later. | `clothing/README.md` "Multi-Tenancy (Phase 02)" |
| Tenant-owned rows | `TenantOwnedModel` (tenant FK, `TenantOwnedManager.for_tenant()`); 41 model classes inherit it. `BusinessOwnedModel` scopes Branch, Warehouse and settings rows through `BusinessProfile` (1:1 with Tenant). 8 models carry their own `tenant` FK, several nullable for "system" rows shared by all tenants (Role, Unit, PaymentMethod, ReturnReason, ...); 33 queries filter on `tenant__isnull`. | `apps/tenants/models/base.py`, `apps/businesses/models.py`, `apps/roles/models.py:153`, `apps/products/models/unit.py`, `apps/payments/models/payment_method.py` |
| Tenant selection | `X-Tenant-ID` (Tenant `public_id`) is read by `resolve_tenant_context()`, which checks an ACTIVE membership. It runs from the DRF permission `HasTenantContext`, deliberately **not** middleware (JWT auth runs inside DRF dispatch). `common/middleware/` is empty. | `apps/tenants/context.py`, `apps/tenants/permissions.py` |
| Tenant from the URL | Two views take the tenant from the path instead of the header: `TenantMemberListView` and `MembershipRoleAssignmentView`. | `apps/tenants/views.py:92`, `apps/roles/views.py:125-150` |
| Query scoping | `TenantScopedQuerySetMixin.get_queryset()` calls `.for_tenant(request.tenant)`; `perform_create` stamps the tenant. | `apps/tenants/mixins.py` |
| Identity | `accounts.User` is global (no tenant). `TenantMembership` joins user and tenant. RBAC (`Permission`, `Role`, `RolePermission`, `TenantMembershipRole`) hangs off the membership. `get_effective_permissions()` joins Permission → Role → membership; `users_with_permission()` joins User → membership → role → permission. | `apps/accounts/models.py`, `apps/tenants/models/membership.py`, `apps/roles/models.py`, `apps/roles/engine.py` |
| User FKs in business data | About 80 FKs from business tables to `accounts.User` (`created_by`, `approved_by`, `confirmed_by`, ...) in 40 model files, and queries join through them, e.g. `values("confirmed_by__email")` in the cashier report and `filter(created_by__public_id=...)` in four list views. | `apps/reports/selectors/sales.py:269-286`, `apps/expenses/views/expense.py:118-120`, `apps/purchasing/views/purchase_order.py:112`, `apps/sales/views/sales_order.py:119`, `apps/documents/filters.py:25` |
| Transactions | 323 `transaction.atomic` uses in 83 files, all on the default alias. 70 `select_for_update`. 2 `transaction.on_commit`. | grep over `apps/`, `common/` |
| Generic FKs | Documents attach to any model through `ContentType` + `object_id`. | `apps/documents/models/attachment.py:40-48`, `apps/documents/models/document.py` |
| Background work | No Celery, Redis or broker (`docker-compose.yml` header, `apps/notifications/tasks.py` docstring, requirements). Work runs as cron-invoked management commands; several sweep **all** tenants in one query (see Findings). | `apps/*/management/commands/` |
| Global unique keys a storefront needs first | `Store.domain` and `StoreAPICredential.key_id` are globally unique, but live in tenant data. Nothing reads `Store.domain` yet. | `apps/settings/models/ecommerce.py:43,64` |
| Files | Every stored file goes through `apps/documents/services.py`; keys are `tenant/<tenant_public_id>/<uuid>.<ext>` in `PUBLIC_MEDIA_ROOT` or `PRIVATE_STORAGE_ROOT`. | `apps/documents/storage.py:78-80` |
| Migrations | 49 migration files, no `RunPython`/`RunSQL`: schema only. | `apps/*/migrations/` |
| Processes | `gunicorn config.wsgi:application` with defaults (1 sync worker). An `asgi.py` also exists. | `backend/Dockerfile:30` |

### Findings that matter for this design (and some that matter today)

1. **User FKs are the main obstacle.** About 80 business-table FKs point at `accounts.User` and some queries join through them. A plain "users in one DB, business data in another" router breaks those joins (Postgres cannot join across databases) and drops the FK constraints.
2. **Every `transaction.atomic` would silently stop protecting shop writes.** All 323 calls use the default alias. If shop data moves to another alias, those blocks wrap the wrong connection: multi-row writes lose atomicity, and the 70 `select_for_update` calls raise `TransactionManagementError`. This is the biggest code change.
3. **Signals fan out from global events to every tenant.** `_handle_login_failure` and `_handle_password_changed` (`apps/notifications/signals.py:374,395`) loop `Tenant.objects.for_user(user)` and write a Notification per tenant. Under per-shop DBs each write must happen inside that shop's context.
4. **Cron sweeps cross tenants in one query.** `detect_orphan_files` iterates `File.objects.filter(...).iterator()` over all tenants (`apps/documents/tasks.py:77`). `generate_recurring_expenses` filters `RecurringExpenseTemplate` across all tenants. `expire_loyalty_points` collects tenants from `LoyaltyProgram` rows. The notification digests and periodic checks loop `Tenant.objects.accessible()` (`apps/notifications/tasks.py:143-168`). Each must become "for each shop: activate, run". The `.iterator()` call also needs `DISABLE_SERVER_SIDE_CURSORS` behind a transaction-mode pooler.
5. **"System" rows are shared today as single rows with `tenant IS NULL`** (system roles, Permission catalogue, units, payment methods, return reasons, currencies). In per-shop DBs every shop needs an identical copy with the **same primary keys**, or role assignments and seeds drift between shops.
6. **Host lookup keys sit inside tenant data.** To route a storefront request by host (BACKEND_UPGRADE 1.1) the backend must find the shop before it knows which database to open. `Store.domain` cannot serve that role from inside a shop DB.
7. **Existing cross-tenant existence oracle (shared DB, today).** `POSSettingsView.patch` looks up `default_payment_method_id` with an unscoped `PaymentMethod.objects.filter(public_id=...)` (`apps/settings/views.py:~172`). The service then rejects another tenant's method with a 400 "does not belong to this business" (`apps/settings/services.py:229-232`), while an unknown id gets a 404. So a member of tenant A can learn whether a UUID is a payment method of some other tenant. No data is written or returned, but it breaks the "one 404 for not-yours and not-found" rule in `apps/tenants/context.py`. Per-shop databases remove it by construction. It is worth a one-line fix (scope by `Q(tenant=None) | Q(tenant=request.tenant)`) whatever happens to this ADR.
8. **ContentType ids are per database.** Generic FKs in documents store `content_type_id`. Shop databases cloned from one template share ids; data copied from the shared DB must have them remapped by `(app_label, model)`.

## Options

| | A. Keep shared rows (today) | B. Schema per shop (`django-tenants`) | C. Database per shop + Django router (**chosen**) |
|---|---|---|---|
| Isolation | Code only: one missed `for_tenant` leaks | Postgres schema + `search_path`; one connection can still reach every schema | A connection can physically see only one shop. A bug can show the wrong shop's data only if it picks the wrong connection, and the router checks that |
| Per-shop backup / restore | Not possible without row surgery | `pg_dump -n <schema>`; restore by schema | `pg_dump` / `pg_restore` of one database; others untouched |
| Move one shop to its own server ("own instance") | Row export by hand | Dump schema, recreate as a DB elsewhere, adjust | Dump one DB, restore elsewhere, change one DSN. Matches the sales promise |
| FKs to the global User | Native | Native (public schema is on the `search_path`) | Need a read-only user mirror in each shop DB (D2) |
| Connections | 1 pool | 1 pool, but `search_path` is session state: unsafe with transaction pooling unless set per transaction | One pool per DB: needs PgBouncer and small pools (D4) |
| Migrations | 1 run | `migrate_schemas`, linear in shops, one big catalogue (200 × ~120 tables in one DB) | `migrate --database` per shop, parallelisable, each catalogue small |
| Code change | None | Replace the Tenant model with `TenantMixin`, add `Domain`, split `SHARED_APPS`/`TENANT_APPS`, replace the tenancy middleware; library owns the lifecycle | Router + context var + middleware, an atomic codemod, mirror sync, per-shop loops in commands (D3, "What must change") |
| Fit with the founder's ask | No | "One database, many schemas": not what was asked | Yes |

## Decision

**C: one PostgreSQL database per shop, plus one control database, on one
Postgres cluster, routed by a Django database router.** It is the only option
that gives what was asked (a database per shop), physical separation that holds
when application code has a bug, per-shop restore that never touches other
shops, and a one-step move of a shop to its own server. Its costs (connections,
the user mirror, the atomic codemod) are bounded and specified below. B was a close second: less code, native
FKs. It would win if per-shop portability stopped mattering and shop count went
far above a few hundred on one cluster.

### D1. Topology

- One Postgres 16 cluster (the version `docker-compose.yml` already uses) on the big server, behind PgBouncer on the same host.
- Databases: `erp_control`, `shop_template` (migrated and seeded, never served), and one `shop_<slug>` per shop.
- Django aliases: `default` set to `{}` (empty, so any query or `atomic()` that was not routed fails loudly instead of landing in the wrong place), `control`, and one `shop_<slug>` alias per shop.
- Shop aliases are built at process start from a registry file written by provisioning (`SHOP_DATABASES_FILE`, JSON: alias → database name; no secrets). A new shop means a graceful worker reload (`kill -HUP` to gunicorn). Adding aliases at runtime is not a supported Django API, so this design does not do it.
- Every database gets the **full schema** (all apps migrate everywhere), so every database is at the same migration state and FK constraints exist everywhere. Tables a database does not use stay empty. The router, not the schema, decides where rows go.

### D2. What lives where, and where global identity lives

**Global identity lives in the control DB.** A user can belong to several
shops (backend README; `TenantQuerySet.for_user`), the admin frontend lists a
user's tenants after login, platform super admins act in any shop, and login
happens before any shop is chosen. JWT `user_id` stays the control-DB primary key.

| Data | Control DB (authority) | Shop DB |
|---|---|---|
| `accounts.User`, `LoginEvent`, `token_blacklist`, `sessions`, `admin`, `auth` | Yes | `accounts_user`: **read-only mirror**, same PK, `password` set unusable, only users who are members of this shop or are referenced by any of its rows |
| `tenants.Tenant` | Yes | Mirror: this shop's one row, same PK |
| `tenants.TenantMembership` | Yes (login, tenant picker, `resolve_tenant_context`) | Mirror: this shop's rows, same PKs (needed by `TenantMembershipRole` FK and `users_with_permission` join) |
| New `ShopDatabase` (tenant 1:1, alias, db name, status `provisioning / live / read_only / migrating / migration_failed / moved`, schema head, last backup) | Yes | No |
| New `ShopDomain` (domain unique → tenant). Replaces `Store.domain` as the lookup key | Yes | `Store` keeps its own `domain` for display/config |
| RBAC: `Permission`, `Role`, `RolePermission`, `TenantMembershipRole` | No | Yes (authority). System roles and the permission catalogue are seeded with identical PKs in every shop |
| Every other app (products ... settings, documents, notifications, reports) | No | Yes |
| `contenttypes` | Yes (for its own models) | Yes (same ids in all shops, cloned from `shop_template`) |

**Why mirrors, not `db_constraint=False`:** with no user table in the shop DB,
the ~80 FKs lose their constraints and the joins in reports and list filters
fail. The mirror keeps every model and query unchanged. The cost is a sync
path, kept small:

- Writes to User, Tenant and TenantMembership go to control first, then an idempotent upsert to each affected shop DB, from the one service layer that already owns them (`apps/tenants/services.py` is documented as the single choke point; user updates go through `apps/accounts/services.py`).
- Cross-database writes are not atomic. Order: control commit, then mirror upsert; on mirror failure the request errors and `ShopDatabase` is flagged `mirror_dirty`. A `reconcile_shop_mirrors` command (cron, and after every restore) re-syncs from control.
- Authentication never reads a mirror. The mirror only serves FKs, joins and RBAC recipient lookups.
- A shop dump never contains password hashes. It does contain names and emails of that shop's own staff, plus any platform admin who acted in it.

### D3. Routing: from request to connection

A new `common/db/` package holds `current_shop` (a `contextvars.ContextVar`, not
`threading.local`, so it is also correct under ASGI), `activate_shop()`, the
router, and the transaction helpers.

1. **Auth** (JWT) loads `request.user` from control, as today.
2. **Shop selection, staff API (`X-Tenant-ID`):** `HasTenantContext` calls `resolve_tenant_context()` unchanged (Tenant + membership read from control). It then calls `activate_shop(tenant)`. That looks up `ShopDatabase` (cached per process), refuses with 503 for this shop only if it is not `live`, sets the context var, and ensures `request.user` has a mirror row (cached upsert). The two URL-kwarg views call `activate_shop()` themselves after their own tenant lookup.
3. **Shop selection, storefront API (host, BACKEND_UPGRADE 1.1):** `X-Store-Domain` → `ShopDomain` (control) → tenant → `activate_shop()`; then the `StoreKey` is checked against `StoreAPICredential` inside that shop DB.
4. **Reset:** `common/middleware/ShopContextMiddleware` resets the context var in a `finally` after every request. It does not resolve the tenant, so the reasoning in `context.py` (resolve after DRF auth) still holds. Without the reset, a worker thread could carry one shop into the next request.
5. **Router** (`common/db/router.py`, `DATABASE_ROUTERS = ["common.db.router.ShopRouter"]`):
   - Platform models (`accounts`, `tenants.Tenant`, `tenants.TenantMembership`, `auth`, `sessions`, `admin`, `token_blacklist`, the new `ShopDatabase`/`ShopDomain`): reads go to control, unless the hint instance lives in a shop DB (a lazy `order.created_by` then reads the mirror). Writes always go to control; mirrors are written only by the sync service with explicit `using=`.
   - Every other model goes to the active shop alias. With no active shop, raise `NoShopSelected` (fail closed). If a hint instance belongs to a **different** shop alias, raise `CrossShopAccess`.
   - `contenttypes`: the active shop if there is one, else control.
   - `allow_relation`: true within one database, or when one side is a platform model (assigning `request.user` / `request.tenant` to a shop row).
   - `allow_migrate`: true everywhere (D1).
6. **Transactions:** `common/db/transaction.py` adds `shop_atomic()` (= `transaction.atomic(using=current_alias())`), `control_atomic()` and `shop_on_commit()`. Every one of the 323 `transaction.atomic` uses is rewritten to one of these. Because `default` is `{}`, any bare `transaction.atomic` left behind raises `ImproperlyConfigured` in the test suite. That error is the safety net for the codemod.
7. **The frontend changes nothing.** The `erp` driver still sends `X-Tenant-ID` with a service account (ADR 0004). The `storefront` driver still sends `X-Store-Domain` and `StoreKey`.

### D4. Connection pooling and counts

Assumptions: production runs gunicorn with 9 sync workers (2 × 4 cores + 1;
today's Dockerfile uses the default of 1) and up to 4 cron commands at once,
so at most **13 concurrent request/job contexts**, each using at most one shop
alias and the control alias at a time.

| Setup | 50 shops | 200 shops | Verdict |
|---|---|---|---|
| Direct to Postgres, persistent (`CONN_MAX_AGE=60`, today's default) | up to 13 × 51 = **663** | 13 × 201 = **2,613** | Fails: Postgres default `max_connections` is 100; each backend costs memory |
| Direct, `CONN_MAX_AGE=0` | ≤ 26 | ≤ 26 | Works, but a new Postgres backend per request per alias (a few ms each) and no cap when workers grow |
| **PgBouncer, transaction mode (chosen):** Django → PgBouncer with `CONN_MAX_AGE=0` for shop aliases, persistent for control | clients ≤ 26; server busy ≤ 13; server idle ≤ 2 per recently used shop, capped at 60 | same: clients ≤ 26; busy ≤ 13; idle capped at 60 | Postgres `max_connections=100` has room. Connection count grows with concurrency, not with shop count |

PgBouncer sketch (verify in the load test):

```ini
[databases]
erp_control = host=127.0.0.1 port=5432 pool_size=10
* = host=127.0.0.1 port=5432        ; fallback entry: every shop_<slug>, no per-shop config

[pgbouncer]
pool_mode = transaction
default_pool_size = 2
min_pool_size = 0
reserve_pool_size = 1
server_idle_timeout = 30
max_user_connections = 60           ; global cap for the app role
max_client_conn = 500
auth_type = scram-sha-256
```

Django shop aliases: `HOST`/`PORT` = PgBouncer, `CONN_MAX_AGE: 0`,
`DISABLE_SERVER_SIDE_CURSORS: True` (required for `.iterator()` under
transaction pooling). No session state is used today (no advisory locks,
`LISTEN` or `SET` found), which keeps transaction pooling safe.

Roles: one runtime role `erp_app` (CONNECT + DML on every shop DB and control)
and one `erp_migrator` that owns the schemas. No `dblink` / `postgres_fdw`
extensions, so a connection can never read another database. Per-shop roles
are optional; add them when a shop is handed its own instance.

Per-database overhead: each shop DB carries the full catalogue (~120 model
tables plus indexes). Measure `shop_template` size and multiply. Expect low
gigabytes at 200 shops, mostly catalogue.

### D5. Migrations across N databases

- New command `migrate_shops`: migrates `control`, then `shop_template`, then every `live` shop in parallel batches (start with 4 to 8), recording each shop's migration head in `ShopDatabase`. Before migrating a shop it sets the shop to `migrating`; on failure it marks it `migration_failed` and continues with the rest. The router returns 503 for failed shops only.
- Deploy order: migrate all, then reload workers. While a rollout runs, some shops are on the old schema and some on the new, so migrations must be **expand/contract**: add nullable columns and new tables in one release, drop old ones in a later release. Today's 49 migrations are schema-only, which keeps this mechanical.
- Tests: pytest-django with `databases = {"control", "shop_a", "shop_b"}` and an isolation suite: a row created under shop A is invisible under B; the router raises on cross-shop instances; a bare `transaction.atomic` fails.

### D6. Provisioning a new shop

`provision_shop --name ... --slug ... --owner-email ... --domain ...`:

1. In control: `TenantService.create_tenant()` (Tenant + owner membership), `ShopDatabase(status=provisioning)`, `ShopDomain`.
2. `CREATE DATABASE shop_<slug> TEMPLATE shop_template OWNER erp_migrator`. This is a file-level copy that takes seconds. It needs no open connections to the template, which is why the template is never served.
3. Append the alias to `SHOP_DATABASES_FILE`; reload workers.
4. `migrate --database shop_<slug>` (normally a no-op) and verify the migration head.
5. Seed: already in the template (`seed_rbac`, `seed_units`, `seed_currencies`, `seed_return_reasons`, `seed_payment_methods`, all with fixed PKs). Then write the mirrors: Tenant row, owner user, membership.
6. `status=live`. The storefront service account (BACKEND_UPGRADE 0.1) is then created as before.

PgBouncer needs no change (fallback `*` entry).

### D7. Backups and restore, per shop

- Nightly `pg_dump -Fc` of control and of every shop DB (in parallel, off-peak), plus the shop's file prefix `tenant/<public_id>/` from both storage roots. Keep 14 daily and 8 weekly copies. Record `last_backup_at` in `ShopDatabase`.
- Cluster-wide WAL archiving (e.g. pgBackRest or WAL-G) for point-in-time recovery. PITR is per cluster. To restore one shop to a point in time: recover the cluster on a scratch host, `pg_dump` that one database, restore it.
- Restore one shop: set `read_only`, restore into `shop_<slug>_restore`, run `migrate` up to the current head, swap names, run `reconcile_shop_mirrors` (users and memberships may have changed in control since the dump), restore the files, set `live`. Other shops are never touched.
- Drill: restore one shop to staging every month; the restore is not trusted until a drill has passed.

### D8. Background jobs

No Celery exists (verified). Every cron command that touches shop data becomes:

```text
for shop in ShopDatabase.objects.using("control").filter(status="live"):
    with activate_shop(shop.tenant): run(tenant=shop.tenant)
```

with per-shop error isolation (the notification tasks already catch per tenant).
This applies to the 7 commands that sweep across tenants
(`generate_recurring_expenses`, `expire_loyalty_points`, `cleanup_documents`,
`cleanup_notifications`, `retry_notification_deliveries`,
`run_periodic_alert_checks`, `send_notification_digests`). The seed commands
run against `shop_template` and, for catalogue changes, every shop.
`seed_e2e_fixtures` targets one named shop.
The two security-alert signals (Finding 3) loop the user's shops and activate each.

If Celery arrives (BACKEND_UPGRADE 2.1), every task takes `tenant_public_id` as
an argument and activates the shop in a `task_prerun` hook. Never rely on the
enqueuing thread's context.

### D9. Cross-shop reporting

There is none today: `apps/reports` is per tenant, and an owner of two
tenants gets two separate reports. Postgres cannot join across databases, so:

- **Platform operations** (shop count, orders per day, storage, last backup): a `platform_metrics` command fans out a small fixed query per shop and writes the results to a control-DB table. This is fine to a few hundred shops.
- **Owner with several shops, or real analytics:** a nightly ETL into a separate `erp_analytics` database (or a warehouse), with `tenant_id` columns restored. Build it only when someone asks for the report.

### D10. Data migration from the current shared database

The current database **becomes the control DB**: it already holds users, tenants,
memberships, token blacklist and sessions. Shops move out one at a time:

1. Build `shop_template` from current migrations and seeds. Seed system rows (`tenant IS NULL`) with the **same PKs** they have in the shared DB, so memberships keep pointing at the same roles.
2. For one tenant: set `ShopDatabase.status=read_only`; the router rejects writes with 503.
3. `CREATE DATABASE shop_<slug> TEMPLATE shop_template`.
4. Copy rows with PKs preserved, table by table in FK order: tenant-owned tables by `tenant_id`, business-owned tables through `business.tenant_id`, child tables without a tenant column (order lines, journal lines, ...) through their parent. Use `COPY (SELECT ...) TO STDOUT` piped into `COPY ... FROM STDIN` with `session_replication_role = replica` during the load. Remap `content_type_id` by `(app_label, model)`. `setval` every sequence to its max id.
5. Write mirrors: the Tenant row, all memberships, and every user referenced by any copied row (including former staff), not only current members.
6. Verify: per-table row counts and a checksum of ids against the shared DB; run the isolation suite against the new alias; click through as the storefront service account.
7. `status=live`. Keep the copied rows in the shared DB, unused, for 30 days. Then delete them, and after the last shop has moved, drop the empty business tables from control. They are left in place as unused tables until a contract migration removes them.

Order: a test tenant first, then the smallest real shop, then the rest in batches.

### D11. "Your own instance"

To move a shop to its own server: set `read_only`, `pg_dump` / `pg_restore` the
database, copy its file prefix, and point the alias at the new host (or run a
separate Django instance with that one shop). Set `ShopDatabase.status=moved`.
Users stay in control. A fully standalone handover additionally needs the
shop's users promoted from mirror to authority. That is a separate, later decision.

## Consequences

Easier:
- A bug in tenant scoping can no longer return another shop's rows, because the connection cannot see them. Finding 7 disappears.
- Per-shop backup, restore, export, deletion ("drop the database") and moving a shop out.
- Per-shop load and size are visible in Postgres stats.

Harder:
- Operations: PgBouncer, N backups, N migrations, a registry file, worker reloads on provisioning.
- Cross-shop features: no joins; fan-out or ETL only.
- Developers must use `shop_atomic()` / `control_atomic()`. The empty `default` alias enforces this in tests.

### Risks

| Risk | Mitigation |
|---|---|
| Context var not reset; one shop leaks into the next request on the same thread | Reset in middleware `finally`; router raises `CrossShopAccess` on hint mismatch; isolation tests run in the same thread back to back |
| A missed `transaction.atomic` writes outside a transaction | `default = {}` makes it fail loudly; codemod plus a lint rule banning bare `transaction.atomic` under `apps/` |
| Mirror drift (suspended member still active in a shop mirror; affects only notification recipients and joins) | Synchronous mirror write in the same services; `reconcile_shop_mirrors` cron; authentication never reads mirrors |
| One shop's migration fails during a deploy | Per-shop `migration_failed` + 503 for that shop only; expand/contract rule |
| Connection exhaustion as workers or cron grow | PgBouncer caps (`max_user_connections`); the formula is busy ≤ concurrency, not shops |
| Catalogue and backup time grow linearly with shops | Parallel dumps and migrations; measure at 50; revisit option B or a second cluster past a few hundred shops |
| Data copy misses a child table | FK-order copy generated from Django's model graph, not a hand list; row-count and checksum verification; old rows kept 30 days |
| Mirrored superuser/staff emails end up in a shop dump that is handed over | Documented. Mirror holds no password hashes; the handover export can strip non-members |

### What the current code must change (backend team; not this repo)

| Change | Files |
|---|---|
| Aliases, router, empty `default`, registry file | `config/settings/base.py` (DATABASES ~161, add `DATABASE_ROUTERS`), new `common/db/router.py`, `common/db/registry.py` |
| Shop context var + reset middleware | new `common/db/context.py`, new `common/middleware/shop_context.py`, `MIDDLEWARE` in `config/settings/base.py` |
| Activate the shop after the membership check | `apps/tenants/context.py` (`resolve_tenant_context`), `apps/tenants/permissions.py` (`HasTenantContext`) |
| URL-kwarg tenant views | `apps/tenants/views.py` (`TenantMemberListView`), `apps/roles/views.py` (`MembershipRoleAssignmentView`: RBAC rows are in the shop DB) |
| Tenant lifecycle endpoints | `apps/tenants/views.py` `TenantViewSet`: `create` (super admin only today) must run provisioning (D6); `update`/`partial_update` must re-sync the Tenant mirror (includes `Tenant.settings`, which holds the storefront's `fashion_space` block) |
| Control-plane models | new `ShopDatabase`, `ShopDomain` in `apps/tenants/models/` |
| Mirror sync | `apps/tenants/services.py` (`create_tenant`, `add_member`, plus status changes), `apps/accounts/services.py` (profile/status changes), new `reconcile_shop_mirrors` command |
| Transaction codemod (323 uses, 83 files) | every `apps/*/services*`, views and models using `transaction.atomic`; `apps/notifications/services.py:294` `on_commit` |
| RBAC reads | `apps/roles/engine.py`: `tenant.memberships.get(...)` reads control, `Permission.objects.filter(...)` reads the shop. Works by identical PKs; add a test |
| Cross-tenant signals | `apps/notifications/signals.py:374,395` loop shops with `activate_shop` |
| Cron commands per shop | the 7 commands listed in D8; `apps/documents/tasks.py:77` |
| Seeds with fixed PKs | `apps/roles/management/commands/seed_rbac.py`, `apps/products/.../seed_units.py`, `apps/settings/.../seed_currencies.py`, `apps/returns/.../seed_return_reasons.py`, `apps/payments/.../seed_payment_methods.py` |
| Host lookup | storefront app (BACKEND_UPGRADE 1.1) reads `ShopDomain` in control, not `Store.domain` |
| New commands | `provision_shop`, `migrate_shops`, `backup_shops`, `restore_shop`, `move_shop_out`, `platform_metrics` |
| Infra | PgBouncer service, `erp_app`/`erp_migrator` roles, WAL archiving, gunicorn worker count, `docker-compose.yml` |

The tenant FK and `for_tenant()` filters stay in place as a second layer of
defence; they cost nothing and make the data copy (D10) a filter.

## Evidence / verification

Verified by reading the backend on 2026-12-20 (counts from grep over `apps/` and
`common/`, excluding tests and migrations): single DB alias and no router; 41
`TenantOwnedModel` subclasses; ~80 `accounts.User` FKs in 40 model files; 323
`transaction.atomic` in 83 files; 70 `select_for_update`; no Celery, Redis or
broker; 49 migrations without `RunPython`/`RunSQL`; file keys prefixed
`tenant/<public_id>/`; Finding 7 at `apps/settings/views.py:~172` and
`apps/settings/services.py:229-232`.

Not verified (do before accepting):
- PgBouncer numbers in D4 under a load test with 50 and 200 shop databases (busy and idle server connections, memory per backend).
- `shop_template` size, and clone, migrate and dump time per shop.
- That the empty `default` alias works with the test runner, admin and `contenttypes` in this project.
- The FK-order copy script against a copy of real data (D10), with row counts and checksums.

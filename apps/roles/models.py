"""
RBAC models: Permission, Role, and the two join tables that connect them
to each other and to a tenant membership.

DESIGN NOTE — relationship to Phase 02's TenantMembership.role:
Phase 02 gave TenantMembership a minimal `role` field (owner/member) —
just enough to answer "can this person edit the tenant's own profile".
That field is UNCHANGED and UNTOUCHED by Phase 04: it still gates
exactly the one thing it always gated
(apps.tenants.permissions.IsTenantOwnerOrSuperAdmin), with zero
regression risk. It is NOT part of the RBAC system.

Everything else — granular, auditable, per-tenant-configurable
authorization for every future business module — goes through the Role/
Permission system defined here instead, connected to TenantMembership
via a many-to-many (see `Role.memberships` below) rather than by adding
a field to Phase 02's model. This was a deliberate choice: it means
Phase 02's model file needed zero changes for Phase 04 to build on it —
see the Phase 04 report for the full reasoning and the alternative that
was rejected (migrating the old field's data into the new system, which
would have touched real rows for no real benefit).
"""

from django.conf import settings as django_settings
from django.db import models
from django.db.models import Q

# The one role that can never be granted through the ordinary tenant
# membership role-assignment flow — see RoleService.assign_role(). It
# exists as a real row (so it can hold every permission and appear in
# the catalog like any other system role) but is deliberately
# unreachable via any tenant-scoped API, precisely because tenant admins
# must never be able to grant platform-level authority (Phase 04 spec
# sections 4, 32, 58).
SUPER_ADMIN_ROLE_CODE = "SUPER_ADMIN"

# The one role code owner-protection logic (section 34-35) keys off of —
# a tenant must always keep at least one active membership holding it.
STORE_OWNER_ROLE_CODE = "STORE_OWNER"

# Permissions in this module are the one thing a custom, tenant-created
# role may never include — see RoleService for enforcement.
PLATFORM_MODULE = "platform"


class PermissionAction(models.TextChoices):
    VIEW = "view", "View"
    CREATE = "create", "Create"
    UPDATE = "update", "Update"
    DELETE = "delete", "Delete"
    APPROVE = "approve", "Approve"
    REJECT = "reject", "Reject"
    EXPORT = "export", "Export"
    IMPORT = "import", "Import"
    PRINT = "print", "Print"
    ADJUST = "adjust", "Adjust"
    TRANSFER = "transfer", "Transfer"
    RECEIVE = "receive", "Receive"
    REFUND = "refund", "Refund"
    CANCEL = "cancel", "Cancel"
    VOID = "void", "Void"
    OPEN = "open", "Open"
    CLOSE = "close", "Close"
    RECONCILE = "reconcile", "Reconcile"
    MANAGE = "manage", "Manage"  # coarse catch-all for a resource with no finer-grained split yet
    ARCHIVE = "archive", "Archive"  # Phase 06
    ACTIVATE = "activate", "Activate"  # Phase 06
    RESERVE = "reserve", "Reserve"  # Phase 08
    RELEASE = "release", "Release"  # Phase 08
    COMPLETE = "complete", "Complete"  # Phase 08
    FINALIZE = "finalize", "Finalize"  # Phase 08
    PREFERRED = "preferred", "Preferred"  # Phase 09
    SUBMIT = "submit", "Submit"  # Phase 10
    SEND = "send", "Send"  # Phase 10
    POST = "post", "Post"  # Phase 10
    SUSPEND = "suspend", "Suspend"  # Phase 11
    CONFIRM = "confirm", "Confirm"  # Phase 12
    FULFILL = "fulfill", "Fulfill"  # Phase 12
    OVERRIDE_PRICE = "override_price", "Override Price"  # Phase 12
    HOLD = "hold", "Hold"  # Phase 13
    RESUME = "resume", "Resume"  # Phase 13
    IN = "in", "In"  # Phase 13
    OUT = "out", "Out"  # Phase 13
    APPLY = "apply", "Apply"  # Phase 13
    DEACTIVATE = "deactivate", "Deactivate"  # Phase 13 — spec section 32 explicitly wants a distinct
    # counterpart to ACTIVATE for POSRegister, unlike every prior phase's DELETE-as-deactivate convention.
    PROCESS = "process", "Process"  # Phase 14 — settling a PaymentTransaction, distinct from CREATE
    PAY = "pay", "Pay"  # Phase 16 — marking an Expense paid, distinct from Phase 14's own PROCESS
    UPLOAD = "upload", "Upload"  # Phase 16 — ExpenseAttachment
    GENERATE = "generate", "Generate"  # Phase 16 — generating an Expense from a RecurringExpenseTemplate
    APPROVE_OWN = "approve_own", "Approve Own"  # Phase 16 spec section 24 — the self-approval override,
    # a distinct, separately-grantable permission rather than a hard-coded role check.
    REVERSE = "reverse", "Reverse"  # Phase 17 — reversing a posted JournalEntry, distinct from CREATE/UPDATE
    TRIAL_BALANCE = "trial_balance", "Trial Balance"  # Phase 17 — one report permission per report,
    GENERAL_LEDGER = "general_ledger", "General Ledger"  # exactly as the spec's own suggested permission
    PROFIT_LOSS = "profit_loss", "Profit and Loss"  # codes list them (accounting.report.<report_name>),
    BALANCE_SHEET = "balance_sheet", "Balance Sheet"  # rather than one coarse accounting.report.view.
    TERMINATE = "terminate", "Terminate"  # Phase 18 — ending an Employee's employment, distinct from DELETE
    RESIGN = "resign", "Resign"  # Phase 18 — an employee-initiated departure, distinct from TERMINATE
    RETIRE = "retire", "Retire"  # Phase 18 — distinct from both of the above
    PAUSE = "pause", "Pause"  # Phase 19 — suspending an active Promotion without archiving it
    OVERRIDE = "override", "Override"  # Phase 19 — bypassing a promotion's own soft eligibility conditions
    # (spec sections 55-56's `promotions.override`, reshaped into this project's
    # <module>.<resource>.<action> convention as `promotions.promotion.override`,
    # the same 2-segment-to-3-segment reshaping already applied to
    # `pos.discount.apply`/`purchasing.purchase_order.export` in earlier phases).
    REDEEM = "redeem", "Redeem"  # Phase 20 — spending loyalty points, distinct from ADJUST (staff-driven correction)
    DOWNLOAD = "download", "Download"  # Phase 23 — actual file bytes, distinct from VIEW (metadata/listing)
    # GENERATE already exists above (Phase 16) — `documents.document.generate`
    # (Phase 23, producing a new invoice/receipt/PO/credit-note PDF) reuses
    # it unchanged rather than defining a second, redundant value.


class Permission(models.Model):
    """
    A single, platform-defined capability: "<module>.<resource>.<action>".

    Every row here is seeded by `manage.py seed_rbac` (see
    management/commands/seed_rbac.py) — there is no API to create one.
    Ordinary tenant users may only ever READ this catalog (to build
    custom roles from it), never write to it (Phase 04 spec section 31/37).
    """

    code = models.CharField(max_length=150, unique=True, editable=False)
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    module = models.CharField(max_length=50, db_index=True)
    resource = models.CharField(max_length=50)
    action = models.CharField(max_length=20, choices=PermissionAction.choices)
    is_system = models.BooleanField(
        default=True, help_text="Always True today — no non-system permission source exists yet."
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["module", "resource", "action"]
        indexes = [
            models.Index(fields=["module"]),
            models.Index(fields=["action"]),
        ]

    def save(self, *args, **kwargs):
        # `code` is always derived, never independently set — this is
        # what keeps it stable and prevents module/resource/action from
        # ever drifting out of sync with the code that's actually used
        # in permission checks throughout the codebase.
        self.code = f"{self.module}.{self.resource}.{self.action}"
        super().save(*args, **kwargs)

    def __str__(self):
        return self.code


class Role(models.Model):
    """
    A named bundle of permissions, assignable to a tenant membership.

    `tenant IS NULL` means a system role (STORE_OWNER, CASHIER, ...) —
    predefined by ERPFORNEPAL, available to every tenant, not editable
    or deletable through the API. `tenant` set means a tenant's own
    custom role, visible and usable only within that tenant.
    """

    tenant = models.ForeignKey(
        "tenants.Tenant",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="custom_roles",
        help_text="Null for a system role available to every tenant; set for one tenant's own custom role.",
    )
    name = models.CharField(max_length=100)
    code = models.SlugField(max_length=100, help_text="Machine-readable identifier, e.g. 'store_owner'.")
    description = models.TextField(blank=True)
    is_system = models.BooleanField(
        default=False, help_text="True for the 8 predefined roles — immutable and un-deletable via the API."
    )
    is_active = models.BooleanField(default=True, help_text="An inactive role grants no permissions to anyone.")
    permissions = models.ManyToManyField(Permission, through="RolePermission", related_name="roles", blank=True)
    memberships = models.ManyToManyField(
        "tenants.TenantMembership",
        through="TenantMembershipRole",
        related_name="roles",
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["tenant_id", "name"]
        constraints = [
            # NULL is never equal to NULL for uniqueness purposes in
            # Postgres, so a plain UniqueConstraint(tenant, code) would
            # silently allow duplicate system-role codes (tenant IS NULL
            # for all of them). Two partial constraints instead: global
            # uniqueness among system roles, tenant-scoped uniqueness
            # among custom ones.
            models.UniqueConstraint(fields=["code"], condition=Q(tenant__isnull=True), name="unique_system_role_code"),
            models.UniqueConstraint(
                fields=["tenant", "code"], condition=Q(tenant__isnull=False), name="unique_tenant_role_code"
            ),
        ]
        indexes = [
            models.Index(fields=["tenant"]),
            models.Index(fields=["code"]),
            models.Index(fields=["is_active"]),
        ]

    def __str__(self):
        return f"{self.name} ({'system' if self.tenant_id is None else self.tenant})"


class RolePermission(models.Model):
    """Role ↔ Permission join. `granted_by` is nullable audit metadata
    (Phase 04 spec section 54's audit-log preparation) — full audit
    logging is a later phase; this at least records who/when without
    building the whole module."""

    role = models.ForeignKey(Role, on_delete=models.CASCADE, related_name="role_permissions")
    permission = models.ForeignKey(Permission, on_delete=models.CASCADE, related_name="role_permissions")
    granted_by = models.ForeignKey(
        django_settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["role", "permission"], name="unique_role_permission")]
        indexes = [models.Index(fields=["role"]), models.Index(fields=["permission"])]


class TenantMembershipRole(models.Model):
    """TenantMembership ↔ Role join — the one and only place a role is
    actually granted to a person, and always scoped to the specific
    tenant membership it was granted through (Phase 04 spec section 2, 21)."""

    membership = models.ForeignKey(
        "tenants.TenantMembership", on_delete=models.CASCADE, related_name="membership_roles"
    )
    role = models.ForeignKey(Role, on_delete=models.CASCADE, related_name="membership_roles")
    assigned_by = models.ForeignKey(
        django_settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    assigned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["membership", "role"], name="unique_membership_role")]
        indexes = [models.Index(fields=["membership"]), models.Index(fields=["role"])]

    def __str__(self):
        return f"{self.membership} -> {self.role}"

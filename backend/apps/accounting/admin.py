"""Accounting administration (Phase 17). Posted journals are read-only
here too — the same immutability the model itself already enforces via
`save()`, defense in depth against a careless admin edit."""

from django.contrib import admin

from .models import Account, AccountingAccountMapping, AccountingPeriod, FiscalYear, JournalEntry, JournalEntryLine


@admin.register(Account)
class AccountAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "account_type", "normal_balance", "business", "is_active", "allow_posting"]
    list_filter = ["account_type", "is_active", "allow_posting"]
    search_fields = ["code", "name", "business__tenant__name"]
    autocomplete_fields = ["business", "parent"]
    readonly_fields = ["public_id", "normal_balance", "is_system", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(FiscalYear)
class FiscalYearAdmin(admin.ModelAdmin):
    list_display = ["name", "business", "start_date", "end_date", "status", "is_current"]
    list_filter = ["status", "is_current"]
    search_fields = ["name", "business__tenant__name"]
    autocomplete_fields = ["business", "closed_by"]
    readonly_fields = ["public_id", "status", "closed_by", "closed_at", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(AccountingPeriod)
class AccountingPeriodAdmin(admin.ModelAdmin):
    list_display = ["name", "fiscal_year", "period_number", "start_date", "end_date", "status"]
    list_filter = ["status"]
    search_fields = ["name", "fiscal_year__name"]
    autocomplete_fields = ["fiscal_year", "closed_by"]
    readonly_fields = ["status", "closed_by", "closed_at", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        return False


class JournalEntryLineInline(admin.TabularInline):
    model = JournalEntryLine
    extra = 0
    fields = ["account", "description", "debit", "credit", "customer", "supplier", "branch", "warehouse"]
    autocomplete_fields = ["account", "customer", "supplier", "branch", "warehouse"]

    def has_change_permission(self, request, obj=None):
        # Immutable once the parent journal is POSTED — the model's own save()/delete()
        # guards enforce this even if admin somehow bypassed this UI hint.
        return obj is None or obj.status == "draft"

    def has_delete_permission(self, request, obj=None):
        return obj is None or obj.status == "draft"


@admin.register(JournalEntry)
class JournalEntryAdmin(admin.ModelAdmin):
    list_display = ["journal_number", "business", "entry_date", "status", "source_type", "posted_at"]
    list_filter = ["status", "source_type"]
    search_fields = ["journal_number", "description", "reference"]
    autocomplete_fields = ["business", "fiscal_year", "accounting_period", "reverses", "posted_by", "created_by"]
    readonly_fields = ["public_id", "journal_number", "status", "posted_by", "posted_at", "created_at", "updated_at"]
    inlines = [JournalEntryLineInline]

    def has_delete_permission(self, request, obj=None):
        return obj is None or obj.status == "draft"


@admin.register(AccountingAccountMapping)
class AccountingAccountMappingAdmin(admin.ModelAdmin):
    list_display = ["mapping_type", "account", "tenant", "is_active"]
    list_filter = ["mapping_type", "is_active"]
    search_fields = ["tenant__name", "account__code", "account__name"]
    autocomplete_fields = ["tenant", "account"]
    readonly_fields = ["created_at", "updated_at"]

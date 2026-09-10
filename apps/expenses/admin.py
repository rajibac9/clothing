"""Expenses administration (Phase 16). Financial history is protected
the same way every other phase's admin protects it — no hard delete
past DRAFT, lifecycle fields read-only (set only via the service layer)."""

from django.contrib import admin

from .models import Expense, ExpenseAttachment, ExpenseCategory, ExpensePayee, RecurringExpenseTemplate


@admin.register(ExpenseCategory)
class ExpenseCategoryAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "parent", "tenant", "is_active", "sort_order"]
    list_filter = ["is_active"]
    search_fields = ["name", "code", "tenant__name"]
    autocomplete_fields = ["tenant", "parent"]
    readonly_fields = ["public_id", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        # Deactivate via the lifecycle instead — see services/categories.py.
        return False


@admin.register(ExpensePayee)
class ExpensePayeeAdmin(admin.ModelAdmin):
    list_display = ["name", "payee_type", "tenant", "is_active"]
    list_filter = ["payee_type", "is_active"]
    search_fields = ["name", "tax_number", "tenant__name"]
    autocomplete_fields = ["tenant"]
    readonly_fields = ["public_id", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        return False


class ExpenseAttachmentInline(admin.TabularInline):
    model = ExpenseAttachment
    extra = 0
    fields = ["file_url", "file_name", "file_type", "file_size", "uploaded_by", "created_at"]
    readonly_fields = ["created_at"]
    autocomplete_fields = ["uploaded_by"]


@admin.register(Expense)
class ExpenseAdmin(admin.ModelAdmin):
    list_display = ["expense_number", "business", "category", "status", "total_amount", "currency", "expense_date"]
    list_filter = ["status", "currency"]
    search_fields = ["expense_number", "description", "reference_number", "payee__name"]
    autocomplete_fields = [
        "business", "category", "payee", "supplier", "branch", "warehouse", "employee", "payment_method",
        "created_by", "submitted_by", "approved_by", "rejected_by", "paid_by", "cancelled_by",
    ]
    readonly_fields = [
        "public_id", "expense_number", "status", "total_amount",
        "submitted_by", "submitted_at", "approved_by", "approved_at",
        "rejected_by", "rejected_at", "paid_by", "paid_at", "cancelled_by", "cancelled_at",
        "created_at", "updated_at",
    ]
    inlines = [ExpenseAttachmentInline]

    def has_delete_permission(self, request, obj=None):
        # Draft-only deletion goes through delete_draft_expense() — never bulk/blind admin delete
        # once submitted/approved/paid (spec section 36).
        return obj is not None and obj.status == "draft"


@admin.register(RecurringExpenseTemplate)
class RecurringExpenseTemplateAdmin(admin.ModelAdmin):
    list_display = ["description", "category", "business", "frequency", "next_run_date", "is_active"]
    list_filter = ["frequency", "is_active"]
    search_fields = ["description", "business__tenant__name"]
    autocomplete_fields = ["business", "category", "payee", "branch", "warehouse", "payment_method", "created_by"]
    readonly_fields = ["public_id", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        return False

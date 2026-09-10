"""Employees administration (Phase 18). Compensation is read-mostly
here too — protecting sensitive data even from a careless admin edit
mirrors this project's usual immutability-in-admin discipline."""

from django.contrib import admin

from .models import Department, EmergencyContact, Employee, EmployeeAddress, EmployeeCompensationProfile, EmployeeDocument, JobPosition


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "parent", "manager", "business", "is_active"]
    list_filter = ["is_active"]
    search_fields = ["name", "code", "business__tenant__name"]
    autocomplete_fields = ["business", "parent", "manager"]
    readonly_fields = ["public_id", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(JobPosition)
class JobPositionAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "department", "level", "business", "is_active"]
    list_filter = ["is_active"]
    search_fields = ["name", "code", "business__tenant__name"]
    autocomplete_fields = ["business", "department"]
    readonly_fields = ["public_id", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        return False


class EmployeeAddressInline(admin.TabularInline):
    model = EmployeeAddress
    extra = 0
    fields = ["address_type", "city", "country", "is_primary", "is_active"]


class EmergencyContactInline(admin.TabularInline):
    model = EmergencyContact
    extra = 0
    fields = ["name", "relationship", "phone", "is_primary", "is_active"]


class EmployeeDocumentInline(admin.TabularInline):
    model = EmployeeDocument
    extra = 0
    fields = ["document_type", "title", "file_url", "expiry_date", "uploaded_by"]
    autocomplete_fields = ["uploaded_by"]


@admin.register(Employee)
class EmployeeAdmin(admin.ModelAdmin):
    list_display = ["employee_number", "display_name", "department", "position", "employment_status", "is_active", "business"]
    list_filter = ["employment_status", "employment_type", "is_active"]
    search_fields = ["employee_number", "first_name", "last_name", "display_name", "email"]
    autocomplete_fields = ["business", "user", "department", "position", "manager", "branch", "warehouse", "status_changed_by", "created_by"]
    readonly_fields = ["public_id", "employee_number", "employment_status", "is_active", "status_changed_by", "status_changed_at", "created_at", "updated_at"]
    inlines = [EmployeeAddressInline, EmergencyContactInline, EmployeeDocumentInline]

    def has_delete_permission(self, request, obj=None):
        return obj is None or (obj.employment_status == "active" and obj.status_changed_at is None)


@admin.register(EmployeeCompensationProfile)
class EmployeeCompensationProfileAdmin(admin.ModelAdmin):
    list_display = ["employee", "base_salary", "currency", "effective_from", "effective_to", "is_active"]
    list_filter = ["is_active", "currency"]
    search_fields = ["employee__employee_number", "employee__first_name", "employee__last_name"]
    autocomplete_fields = ["employee", "created_by"]
    readonly_fields = ["is_active", "created_at", "updated_at"]

    def has_delete_permission(self, request, obj=None):
        return False

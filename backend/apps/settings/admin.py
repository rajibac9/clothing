from django.contrib import admin

from .models import (
    BusinessSettings,
    Currency,
    DocumentPrefix,
    DocumentSettings,
    EcommerceSettings,
    POSSettings,
    PurchaseSettings,
    SalesSettings,
    SettingsChangeLog,
    Store,
    StoreAPICredential,
    TaxSettings,
    UserPreference,
)


@admin.register(Currency)
class CurrencyAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "symbol", "decimal_places", "is_active"]
    search_fields = ["code", "name"]


@admin.register(Store)
class StoreAdmin(admin.ModelAdmin):
    list_display = ["name", "domain", "business", "is_active", "inventory_sync_mode", "price_sync_mode"]
    search_fields = ["name", "domain"]


@admin.register(SettingsChangeLog)
class SettingsChangeLogAdmin(admin.ModelAdmin):
    list_display = ["tenant", "scope", "field_name", "old_value", "new_value", "changed_by", "created_at"]
    list_filter = ["scope"]
    readonly_fields = [f.name for f in SettingsChangeLog._meta.fields]

    def has_add_permission(self, request):
        return False


for model in (BusinessSettings, SalesSettings, PurchaseSettings, POSSettings, TaxSettings, DocumentSettings, EcommerceSettings, StoreAPICredential, DocumentPrefix, UserPreference):
    admin.site.register(model)

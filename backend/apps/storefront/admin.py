from django.contrib import admin

from .models import OnlineOrder, SiteRefresh


@admin.register(OnlineOrder)
class OnlineOrderAdmin(admin.ModelAdmin):
    list_display = ["__str__", "store", "stage", "phone", "hold_expires_at", "created_at"]
    list_filter = ["store"]
    raw_id_fields = ["tenant", "store", "sales_order", "accepted_by"]


@admin.register(SiteRefresh)
class SiteRefreshAdmin(admin.ModelAdmin):
    list_display = ["store", "tags", "attempts", "next_attempt_at", "last_error"]

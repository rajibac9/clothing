from django.contrib import admin

from .models import CourierBranch, CourierStatement, Shipment, ShopCourier, ShopPayout


@admin.register(Shipment)
class ShipmentAdmin(admin.ModelAdmin):
    list_display = ("reference", "tenant", "courier", "state", "courier_status", "created_at")
    list_filter = ("courier", "state")
    search_fields = ("reference", "courier_order_id")
    raw_id_fields = ("tenant", "sales_order", "booked_by")


@admin.register(ShopCourier)
class ShopCourierAdmin(admin.ModelAdmin):
    list_display = ("tenant", "courier", "is_active")
    raw_id_fields = ("tenant",)


@admin.register(CourierBranch)
class CourierBranchAdmin(admin.ModelAdmin):
    list_display = ("name", "courier", "district", "fee", "is_active", "synced_at")
    list_editable = ("fee",)
    list_filter = ("courier", "is_active")
    search_fields = ("name", "district")


class ReadOnly(admin.ModelAdmin):
    """Money that was recorded: read here, changed only by the services."""

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(CourierStatement)
class CourierStatementAdmin(ReadOnly):
    list_display = ("reference", "courier", "paid_on", "received", "fees")
    list_filter = ("courier",)


@admin.register(ShopPayout)
class ShopPayoutAdmin(ReadOnly):
    list_display = ("tenant", "amount", "paid_on", "reference")

from django.contrib import admin

from .models import CourierBranch, Shipment, ShopCourier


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

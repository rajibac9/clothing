from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import (
    AdjustStockView,
    InventoryBalanceViewSet,
    InventorySettingsView,
    OpeningStockView,
    ReceiveStockView,
    StockCountViewSet,
    StockMovementViewSet,
    StockReservationViewSet,
    StockTransferViewSet,
)

router = SimpleRouter()
router.register("inventory/movements", StockMovementViewSet, basename="stock-movement")
router.register("inventory/transfers", StockTransferViewSet, basename="stock-transfer")
router.register("inventory/reservations", StockReservationViewSet, basename="stock-reservation")
router.register("inventory/counts", StockCountViewSet, basename="stock-count")
# Registered LAST: its detail route's UUID-only lookup_value_regex means
# "movements"/"transfers"/"reservations"/"counts"/"settings"/"opening-stock"/
# "receive"/"adjust" never match it as a would-be {id}, but registering
# the most general prefix ("inventory") last keeps the more specific
# sub-resource routes unambiguous to read regardless of match order.
router.register("inventory", InventoryBalanceViewSet, basename="inventory-balance")

urlpatterns = [
    path("inventory/opening-stock/", OpeningStockView.as_view(), name="inventory-opening-stock"),
    path("inventory/receive/", ReceiveStockView.as_view(), name="inventory-receive"),
    path("inventory/adjust/", AdjustStockView.as_view(), name="inventory-adjust"),
    path("inventory/settings/", InventorySettingsView.as_view(), name="inventory-settings"),
    path("", include(router.urls)),
]

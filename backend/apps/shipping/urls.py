from rest_framework.routers import SimpleRouter

from .cash_views import PayoutViewSet, ShopCashViewSet, StatementViewSet
from .views import CourierViewSet, ShipmentViewSet

router = SimpleRouter()
router.register("couriers", CourierViewSet, basename="courier")
router.register("shipments", ShipmentViewSet, basename="shipment")
router.register("courier-statements", StatementViewSet, basename="courier-statement")
router.register("courier-payouts", PayoutViewSet, basename="courier-payout")
router.register("courier-cash", ShopCashViewSet, basename="courier-cash")
urlpatterns = router.urls

from rest_framework.routers import SimpleRouter

from .views import CourierViewSet, ShipmentViewSet

router = SimpleRouter()
router.register("couriers", CourierViewSet, basename="courier")
router.register("shipments", ShipmentViewSet, basename="shipment")
urlpatterns = router.urls

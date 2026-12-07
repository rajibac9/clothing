from rest_framework.routers import SimpleRouter

from .views import SalesFulfillmentViewSet, SalesOrderViewSet

router = SimpleRouter()
router.register("sales-orders", SalesOrderViewSet, basename="sales-order")
router.register("sales-fulfillments", SalesFulfillmentViewSet, basename="sales-fulfillment")

urlpatterns = router.urls

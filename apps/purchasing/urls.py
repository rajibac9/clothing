from rest_framework.routers import SimpleRouter

from .views import GoodsReceiptViewSet, PurchaseOrderViewSet

router = SimpleRouter()
router.register("purchase-orders", PurchaseOrderViewSet, basename="purchase-order")
router.register("goods-receipts", GoodsReceiptViewSet, basename="goods-receipt")

urlpatterns = router.urls

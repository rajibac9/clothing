from rest_framework.routers import SimpleRouter

from .views import SupplierAddressViewSet, SupplierContactViewSet, SupplierProductViewSet, SupplierViewSet

router = SimpleRouter()
router.register("suppliers", SupplierViewSet, basename="supplier")
router.register("supplier-contacts", SupplierContactViewSet, basename="supplier-contact")
router.register("supplier-addresses", SupplierAddressViewSet, basename="supplier-address")
router.register("supplier-products", SupplierProductViewSet, basename="supplier-product")

urlpatterns = router.urls

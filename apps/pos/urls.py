from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import POSCartViewSet, POSProductBarcodeView, POSProductSearchView, POSRegisterViewSet, POSSessionViewSet

router = SimpleRouter()
router.register("pos/registers", POSRegisterViewSet, basename="pos-register")
router.register("pos/sessions", POSSessionViewSet, basename="pos-session")
router.register("pos/carts", POSCartViewSet, basename="pos-cart")

urlpatterns = [
    path("pos/products/search/", POSProductSearchView.as_view(), name="pos-product-search"),
    path("pos/products/barcode/<str:barcode>/", POSProductBarcodeView.as_view(), name="pos-product-barcode"),
    path("", include(router.urls)),
]

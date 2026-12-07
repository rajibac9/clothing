from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import CustomerAddressViewSet, CustomerDuplicateCheckView, CustomerGroupViewSet, CustomerViewSet

router = SimpleRouter()
router.register("customer-groups", CustomerGroupViewSet, basename="customer-group")
router.register("customer-addresses", CustomerAddressViewSet, basename="customer-address")
router.register("customers", CustomerViewSet, basename="customer")

urlpatterns = [
    path("customers/duplicate-check/", CustomerDuplicateCheckView.as_view(), name="customer-duplicate-check"),
    path("", include(router.urls)),
]

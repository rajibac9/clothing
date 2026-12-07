from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import ReturnReasonViewSet, SalesReturnViewSet

router = SimpleRouter()
router.register("returns/reasons", ReturnReasonViewSet, basename="return-reason")
router.register("returns", SalesReturnViewSet, basename="sales-return")

urlpatterns = [
    path("", include(router.urls)),
]

from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("shops", views.ShopViewSet, basename="platform-shop")

urlpatterns = [
    path("overview/", views.OverviewView.as_view(), name="platform-overview"),
    path("couriers/<slug:code>/addresses/", views.CourierAddressesView.as_view(), name="platform-courier-addresses"),
    *router.urls,
]

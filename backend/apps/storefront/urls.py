from django.urls import include, path
from rest_framework.routers import SimpleRouter

from . import admin_views, chat_views, views

router = SimpleRouter()
router.register("online-orders", views.OnlineOrderViewSet, basename="online-order")
router.register("chat-orders", chat_views.ChatOrderViewSet, basename="chat-order")

site = [
    path("world/", views.WorldView.as_view(), name="storefront-world"),
    path("pieces/", views.PieceListView.as_view(), name="storefront-pieces"),
    path("pieces/<slug:slug>/", views.PieceView.as_view(), name="storefront-piece"),
    path("collections/", views.CollectionListView.as_view(), name="storefront-collections"),
    path("collections/<slug:slug>/", views.CollectionView.as_view(), name="storefront-collection"),
    path("stock/", views.StockView.as_view(), name="storefront-stock"),
    path("health/", views.HealthView.as_view(), name="storefront-health"),
    path("delivery-areas/", views.DeliveryAreasView.as_view(), name="storefront-delivery-areas"),
    path("checkout/quote/", views.QuoteView.as_view(), name="storefront-quote"),
    path("checkout/email/send/", views.SendCodeView.as_view(), name="storefront-email-send"),
    path("checkout/email/verify/", views.VerifyCodeView.as_view(), name="storefront-email-verify"),
    path("checkout/place/", views.PlaceOrderView.as_view(), name="storefront-place"),
    path("orders/<uuid:public_id>/", views.OrderView.as_view(), name="storefront-order"),
    path("orders/<uuid:public_id>/pay/", views.PayView.as_view(), name="storefront-pay"),
]

urlpatterns = [
    path("storefront/", include(site)),
    path("settings/website/", admin_views.WebsiteSettingsView.as_view(), name="settings-website"),
    path("shops/", admin_views.ShopListView.as_view(), name="shop-list"),
    *router.urls,
]

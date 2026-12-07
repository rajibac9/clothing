from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import PaymentMethodViewSet, PaymentProviderViewSet, PaymentTransactionViewSet, PaymentViewSet, PaymentWebhookView

router = SimpleRouter()
router.register("payments/methods", PaymentMethodViewSet, basename="payment-method")
router.register("payments/providers", PaymentProviderViewSet, basename="payment-provider")
router.register("payments/transactions", PaymentTransactionViewSet, basename="payment-transaction")
router.register("payments", PaymentViewSet, basename="payment")

urlpatterns = [
    path("payments/webhooks/<str:provider_code>/", PaymentWebhookView.as_view(), name="payment-webhook"),
    path("", include(router.urls)),
]

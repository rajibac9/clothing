from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import (
    CustomerLoyaltyEnrollView,
    CustomerLoyaltySummaryView,
    LoyaltyAccountViewSet,
    LoyaltyProgramViewSet,
    LoyaltyTierViewSet,
    ValidateRedemptionView,
)

router = SimpleRouter()
router.register("loyalty/programs", LoyaltyProgramViewSet, basename="loyalty-program")
router.register("loyalty/tiers", LoyaltyTierViewSet, basename="loyalty-tier")
router.register("loyalty/accounts", LoyaltyAccountViewSet, basename="loyalty-account")

urlpatterns = [
    # Registered BEFORE the router include, mirroring apps.promotions/apps.pos's
    # own "static path before router" ordering.
    path("loyalty/validate-redemption/", ValidateRedemptionView.as_view(), name="loyalty-validate-redemption"),
    path("customers/<uuid:customer_id>/loyalty/", CustomerLoyaltySummaryView.as_view(), name="customer-loyalty-summary"),
    path("customers/<uuid:customer_id>/loyalty/enroll/", CustomerLoyaltyEnrollView.as_view(), name="customer-loyalty-enroll"),
    path("", include(router.urls)),
]

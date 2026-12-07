from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import CouponCodeViewSet, PromotionUsageViewSet, PromotionViewSet, ValidatePromotionsView

router = SimpleRouter()
router.register("promotions", PromotionViewSet, basename="promotion")
router.register("coupons", CouponCodeViewSet, basename="coupon")
router.register("promotion-usages", PromotionUsageViewSet, basename="promotion-usage")

urlpatterns = [
    # Registered BEFORE the router include so `/promotions/validate/`
    # never risks being swallowed by `/promotions/{public_id}/` — mirrors
    # apps.pos.urls's own product-search-before-router ordering.
    path("promotions/validate/", ValidatePromotionsView.as_view(), name="promotion-validate"),
    path("", include(router.urls)),
]

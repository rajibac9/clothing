from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import AlertRuleViewSet, NotificationPreferencesView, NotificationTypePreferenceView, NotificationViewSet

router = SimpleRouter()
router.register("notifications", NotificationViewSet, basename="notification")
router.register("notifications/rules", AlertRuleViewSet, basename="notification-rule")

urlpatterns = [
    # Registered BEFORE the router include, mirroring apps.loyalty/apps.promotions's
    # own "static path before router" ordering.
    # One combined endpoint (spec sections 32, 56, 59-60) returning BOTH
    # the per-type channel toggles and quiet-hours/digest/language
    # settings — PATCH only ever touches the latter (see
    # NotificationTypePreferenceView below for the per-type PUT).
    path("notifications/preferences/", NotificationPreferencesView.as_view(), name="notification-preferences"),
    path(
        "notifications/preferences/<str:notification_type>/",
        NotificationTypePreferenceView.as_view(),
        name="notification-type-preference",
    ),
    # spec section 34's own `/api/v1/alerts/{id}/resolve/` naming, aliasing
    # the SAME NotificationViewSet.resolve action — an alert IS a
    # Notification row (see models.Notification's own docstring), never a
    # second resource.
    path(
        "alerts/<uuid:public_id>/resolve/",
        NotificationViewSet.as_view({"post": "resolve"}),
        name="alert-resolve",
    ),
    path(
        "alerts/<uuid:public_id>/acknowledge/",
        NotificationViewSet.as_view({"post": "acknowledge"}),
        name="alert-acknowledge",
    ),
    path("", include(router.urls)),
]

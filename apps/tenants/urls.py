from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import TenantCurrentView, TenantMemberListView, TenantViewSet

router = SimpleRouter()
router.register("tenants", TenantViewSet, basename="tenant")

urlpatterns = [
    # Static paths first: "current" never collides with the UUID-typed
    # <public_id> path converter below, but keeping literal routes ahead
    # of the router registration is the clearer convention regardless.
    path("tenants/current/", TenantCurrentView.as_view(), name="tenant-current"),
    path("tenants/<uuid:public_id>/members/", TenantMemberListView.as_view(), name="tenant-members"),
    path("", include(router.urls)),
]

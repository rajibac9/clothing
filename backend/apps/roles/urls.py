from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import MembershipRoleAssignmentView, PermissionListView, RoleViewSet

router = SimpleRouter()
router.register("roles", RoleViewSet, basename="role")

urlpatterns = [
    path("permissions/", PermissionListView.as_view(), name="permission-list"),
    path(
        "tenants/<uuid:tenant_public_id>/members/<int:membership_id>/roles/",
        MembershipRoleAssignmentView.as_view(),
        name="membership-role-assignment",
    ),
    path("", include(router.urls)),
]

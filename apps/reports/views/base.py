"""
Shared base for every report view (Phase 21 spec section 5 — read-only;
section 65 — never trust a frontend filter for security). Every view:

1. requires `IsAuthenticated` + `HasTenantContext` + one specific
   `reports.<domain>.view` permission (Development Rule: no hard-coded
   role names, only the Phase 04 RBAC engine — see `apps.roles.engine`);
2. resolves EVERY filter (branch/warehouse/category/... ids) through
   `apps.reports.resolvers` before it ever reaches a selector, so a
   cross-tenant id 404s instead of silently leaking another tenant's row
   (Development Rule 12);
3. never accepts a raw SQL/order field from the client (`params.py`'s
   own allowlists).
"""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..resolvers import resolve_business


class ReportAPIView(SuccessEnvelopeMixin, APIView):
    """Subclasses set `permission_code = 'reports.<domain>.view'`."""

    permission_code = None

    def get_permissions(self):
        assert self.permission_code, f"{type(self).__name__} must set permission_code"
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(self.permission_code)()]

    def business(self, request):
        return resolve_business(request.tenant)

    def ok(self, data):
        return Response(data)

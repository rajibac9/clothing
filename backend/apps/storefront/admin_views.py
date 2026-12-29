"""
For the admin app, with the usual staff login:

    GET/PATCH  /api/v1/settings/website/    the owner's choices for the website
"""

from types import SimpleNamespace

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions.exceptions import ApplicationError
from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.settings.resolvers import resolve_business
from apps.tenants.permissions import HasTenantContext

from . import website_settings
from .services.shop import Shop


class WebsiteSettingsView(SuccessEnvelopeMixin, APIView):
    def get_permissions(self):
        code = "settings.setting.update" if self.request.method == "PATCH" else "settings.setting.view"
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def _business(self):
        business = resolve_business(self.request.tenant)
        if business is None:
            raise ApplicationError("This tenant has no business profile configured yet.")
        return business

    def get(self, request):
        business = self._business()
        # The settings are edited before any website is connected, so there may be no Store yet.
        return Response(website_settings.describe(Shop(SimpleNamespace(business=business))))

    def patch(self, request):
        business = self._business()
        serializer = website_settings.WebsiteSettingsSerializer(data=request.data, context={"business": business})
        serializer.is_valid(raise_exception=True)
        website_settings.update(tenant=request.tenant, data=serializer.validated_data)
        business.refresh_from_db()
        return Response(website_settings.describe(Shop(SimpleNamespace(business=business))))

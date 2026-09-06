"""
    GET   /api/v1/inventory/settings/
    PATCH /api/v1/inventory/settings/

One InventorySettings row per tenant — same singleton-by-tenant-context
shape as apps.businesses.views.BusinessProfileView, created on first
PATCH rather than requiring an explicit POST first (there's exactly one
sensible default state — `default_allow_negative_stock=False` — so
there's nothing a client must supply before this resource "exists").
"""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext

from ..models import InventorySettings
from ..serializers import InventorySettingsSerializer, InventorySettingsWriteSerializer


class InventorySettingsView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext]

    def get_permissions(self):
        code = "inventory.settings.manage" if self.request.method == "PATCH" else "inventory.stock.view"
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get(self, request):
        settings_row, _created = InventorySettings.objects.get_or_create(tenant=request.tenant)
        return Response(InventorySettingsSerializer(settings_row).data)

    def patch(self, request):
        settings_row, _created = InventorySettings.objects.get_or_create(tenant=request.tenant)
        serializer = InventorySettingsWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        for field, value in serializer.validated_data.items():
            setattr(settings_row, field, value)
        settings_row.full_clean()
        settings_row.save()
        return Response(InventorySettingsSerializer(settings_row).data)

"""
    GET/PATCH/DELETE /api/v1/supplier-addresses/{id}/    ?supplier= filters the list

Mirrors views/contact.py exactly — see that module's docstring.
"""

from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext

from ..models import SupplierAddress
from ..serializers import SupplierAddressSerializer, SupplierAddressWriteSerializer
from ..services import SupplierAddressService


class SupplierAddressViewSet(
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = SupplierAddress.objects.select_related("supplier", "supplier__tenant")
    serializer_class = SupplierAddressSerializer
    lookup_field = "pk"
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_permissions(self):
        code = {
            "partial_update": "suppliers.address.update",
            "destroy": "suppliers.address.delete",
        }.get(self.action, "suppliers.address.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset().filter(supplier__tenant=self.request.tenant)
        supplier_id = self.request.query_params.get("supplier")
        if supplier_id:
            queryset = queryset.filter(supplier__public_id=supplier_id)
        return queryset

    def partial_update(self, request, *args, **kwargs):
        address = self.get_object()
        serializer = SupplierAddressWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        address = SupplierAddressService.update_address(address=address, **serializer.validated_data)
        return Response(SupplierAddressSerializer(address).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        SupplierAddressService.deactivate_address(address=self.get_object())
        return Response(status=204)

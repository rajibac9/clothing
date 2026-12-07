"""
    GET/PATCH/DELETE /api/v1/supplier-contacts/{id}/    ?supplier= filters the list

No POST here — a contact is always created via
POST /api/v1/suppliers/{supplier_id}/contacts/ (SupplierViewSet.contacts),
which resolves and validates the supplier from the URL rather than
trusting a client-supplied supplier id in the body. DELETE deactivates,
never a hard delete (spec section 37).
"""

from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext

from ..models import SupplierContact
from ..serializers import SupplierContactSerializer, SupplierContactWriteSerializer
from ..services import SupplierContactService


class SupplierContactViewSet(
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = SupplierContact.objects.select_related("supplier", "supplier__tenant")
    serializer_class = SupplierContactSerializer
    lookup_field = "pk"
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_permissions(self):
        code = {
            "partial_update": "suppliers.contact.update",
            "destroy": "suppliers.contact.delete",
        }.get(self.action, "suppliers.contact.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        # Not a *OwnedModel (no .for_tenant()) — scoped explicitly
        # through the owning Supplier, which IS tenant-owned.
        queryset = super().get_queryset().filter(supplier__tenant=self.request.tenant)
        supplier_id = self.request.query_params.get("supplier")
        if supplier_id:
            queryset = queryset.filter(supplier__public_id=supplier_id)
        return queryset

    def partial_update(self, request, *args, **kwargs):
        contact = self.get_object()
        serializer = SupplierContactWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        contact = SupplierContactService.update_contact(contact=contact, **serializer.validated_data)
        return Response(SupplierContactSerializer(contact).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        SupplierContactService.deactivate_contact(contact=self.get_object())
        return Response(status=204)

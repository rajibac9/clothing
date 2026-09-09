"""
    GET/PATCH/DELETE /api/v1/customer-addresses/{id}/    ?customer= filters the list

Create only via the nested action on CustomerViewSet
(POST /api/v1/customers/{id}/addresses/) — mirrors
apps.suppliers.views.address exactly.
"""

from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext

from ..models import CustomerAddress
from ..serializers import CustomerAddressSerializer, CustomerAddressWriteSerializer
from ..services import deactivate_customer_address, update_customer_address


class CustomerAddressViewSet(
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = CustomerAddress.objects.select_related("customer", "customer__tenant")
    serializer_class = CustomerAddressSerializer
    lookup_field = "pk"
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_permissions(self):
        code = {
            "partial_update": "customers.address.update",
            "destroy": "customers.address.delete",
        }.get(self.action, "customers.address.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset().filter(customer__tenant=self.request.tenant)
        customer_id = self.request.query_params.get("customer")
        if customer_id:
            queryset = queryset.filter(customer__public_id=customer_id)
        return queryset

    def partial_update(self, request, *args, **kwargs):
        address = self.get_object()
        serializer = CustomerAddressWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        address = update_customer_address(address=address, **serializer.validated_data)
        return Response(CustomerAddressSerializer(address).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        deactivate_customer_address(address=self.get_object())
        return Response(status=204)

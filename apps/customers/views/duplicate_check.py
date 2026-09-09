"""
    POST /api/v1/customers/duplicate-check/

Returns POSSIBLE matches only (spec sections 20-21, 57) — never blocks
or merges. Gated behind `customers.customer.view` (a read-only lookup,
not a create/update action).
"""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext

from ..serializers import CustomerListSerializer, DuplicateCheckSerializer
from ..services import find_possible_duplicate_customers


class CustomerDuplicateCheckView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext, HasRBACPermission("customers.customer.view")]

    def post(self, request):
        serializer = DuplicateCheckSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        exclude_customer_id = data.pop("exclude_customer_id", None)

        exclude_pk = None
        if exclude_customer_id:
            from django.shortcuts import get_object_or_404

            from ..models import Customer

            exclude_pk = get_object_or_404(Customer.objects.for_tenant(request.tenant), public_id=exclude_customer_id).pk

        matches = find_possible_duplicate_customers(tenant=request.tenant, exclude_pk=exclude_pk, **data)
        return Response({"matches": CustomerListSerializer(matches, many=True).data})

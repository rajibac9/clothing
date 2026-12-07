"""GET /api/v1/documents/storage-usage/ — spec section 64's dashboard example."""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext
from common.exceptions.exceptions import ApplicationError
from common.mixins import SuccessEnvelopeMixin

from ..resolvers import resolve_business
from ..serializers import StorageUsageSerializer
from ..services import get_or_create_storage_usage


class StorageUsageView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext, HasRBACPermission("documents.document.view")]

    def get(self, request):
        business = resolve_business(request.tenant)
        if business is None:
            raise ApplicationError("This tenant has no business profile configured yet.")
        usage = get_or_create_storage_usage(business)
        return Response(StorageUsageSerializer(usage).data)

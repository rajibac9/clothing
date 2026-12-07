"""
    GET    /api/v1/business/
    POST   /api/v1/business/
    PATCH  /api/v1/business/

Deliberately NOT a ViewSet with a `{id}` in the URL, despite the Phase 05
spec's suggested endpoint list showing one: there is exactly one
BusinessProfile per tenant (OneToOneField), addressed the same way
GET /api/v1/tenants/current/ already is — by tenant context
(X-Tenant-ID), never by a separate business id a client would look up.
No DELETE either: a business is deactivated by changing Tenant.status
(already the case since Phase 02 — see apps/tenants/views.py), not by a
second, independent flag here.
"""

from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext

from .models import BusinessProfile
from .serializers import BusinessProfileSerializer, BusinessProfileWriteSerializer
from .services import BusinessProfileService


class BusinessProfileView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext]

    def get_permissions(self):
        code = {
            "POST": "business.business.create",
            "PATCH": "business.business.update",
        }.get(self.request.method, "business.business.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get(self, request):
        profile = get_object_or_404(BusinessProfile, tenant=request.tenant)
        return Response(BusinessProfileSerializer(profile).data)

    def post(self, request):
        serializer = BusinessProfileWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile = BusinessProfileService.create_profile(tenant=request.tenant, **serializer.validated_data)
        return Response(BusinessProfileSerializer(profile).data, status=201)

    def patch(self, request):
        profile = get_object_or_404(BusinessProfile, tenant=request.tenant)
        serializer = BusinessProfileWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        profile = BusinessProfileService.update_profile(profile=profile, **serializer.validated_data)
        return Response(BusinessProfileSerializer(profile).data)

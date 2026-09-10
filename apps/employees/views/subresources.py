"""
    GET/PATCH/DELETE /api/v1/employee-addresses/{id}/
    GET/PATCH/DELETE /api/v1/emergency-contacts/{id}/
    DELETE           /api/v1/employee-documents/{id}/
    GET/PATCH        /api/v1/employee-compensation/{id}/

Plain-integer-id, nested-resource convention (Development Rule — the
same class of record as `.../lines/{line_id}/` elsewhere in this
project) — never independently sensitive to enumerate, always reached
through its owning Employee's own tenant-scoped queryset first.
"""

from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import EmergencyContact, EmployeeAddress, EmployeeCompensationProfile, EmployeeDocument
from ..serializers import (
    EmergencyContactSerializer,
    EmergencyContactUpdateSerializer,
    EmployeeAddressSerializer,
    EmployeeAddressUpdateSerializer,
    EmployeeCompensationProfileSerializer,
    EmployeeCompensationProfileUpdateSerializer,
    EmployeeDocumentSerializer,
)
from ..services import (
    deactivate_emergency_contact,
    deactivate_employee_address,
    delete_employee_document,
    update_compensation_profile,
    update_emergency_contact,
    update_employee_address,
)


class EmployeeAddressViewSet(SuccessEnvelopeMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    queryset = EmployeeAddress.objects.select_related("employee__business")
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action in ("update", "partial_update"):
            return EmployeeAddressUpdateSerializer
        return EmployeeAddressSerializer

    def get_permissions(self):
        code = {"partial_update": "employees.address.update", "update": "employees.address.update", "destroy": "employees.address.delete"}.get(
            self.action, "employees.address.view"
        )
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        return super().get_queryset().filter(employee__business__tenant=self.request.tenant)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        address = update_employee_address(address=self.get_object(), **serializer.validated_data)
        return Response(EmployeeAddressSerializer(address).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        deactivate_employee_address(address=self.get_object())
        return Response(status=204)


class EmergencyContactViewSet(SuccessEnvelopeMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    queryset = EmergencyContact.objects.select_related("employee__business")
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action in ("update", "partial_update"):
            return EmergencyContactUpdateSerializer
        return EmergencyContactSerializer

    def get_permissions(self):
        code = {
            "partial_update": "employees.emergency_contact.update",
            "update": "employees.emergency_contact.update",
            "destroy": "employees.emergency_contact.delete",
        }.get(self.action, "employees.emergency_contact.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        return super().get_queryset().filter(employee__business__tenant=self.request.tenant)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        contact = update_emergency_contact(contact=self.get_object(), **serializer.validated_data)
        return Response(EmergencyContactSerializer(contact).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        deactivate_emergency_contact(contact=self.get_object())
        return Response(status=204)


class EmployeeDocumentViewSet(SuccessEnvelopeMixin, mixins.RetrieveModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    queryset = EmployeeDocument.objects.select_related("employee__business")
    serializer_class = EmployeeDocumentSerializer
    http_method_names = ["get", "delete", "head", "options"]

    def get_permissions(self):
        code = {"destroy": "employees.document.delete"}.get(self.action, "employees.document.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        return super().get_queryset().filter(employee__business__tenant=self.request.tenant)

    def destroy(self, request, *args, **kwargs):
        delete_employee_document(document=self.get_object())
        return Response(status=204)


class EmployeeCompensationProfileViewSet(SuccessEnvelopeMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """No DELETE — a compensation record is historical financial data
    once created (the same 'never destructively remove history'
    discipline this project applies everywhere else); superseding it
    means creating a new profile via create_compensation_profile()."""

    queryset = EmployeeCompensationProfile.objects.select_related("employee__business")
    http_method_names = ["get", "patch", "head", "options"]

    def get_serializer_class(self):
        if self.action in ("update", "partial_update"):
            return EmployeeCompensationProfileUpdateSerializer
        return EmployeeCompensationProfileSerializer

    def get_permissions(self):
        code = {"partial_update": "employees.compensation.update", "update": "employees.compensation.update"}.get(
            self.action, "employees.compensation.view"
        )
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        return super().get_queryset().filter(employee__business__tenant=self.request.tenant)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        profile = update_compensation_profile(profile=self.get_object(), **serializer.validated_data)
        return Response(EmployeeCompensationProfileSerializer(profile).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

"""
    GET/POST         /api/v1/departments/        ?is_active= ?parent=
    GET/PATCH/DELETE /api/v1/departments/{id}/    DELETE deactivates, never a hard delete
    POST             /api/v1/departments/{id}/activate/
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import Department
from ..resolvers import resolve_business, resolve_department, resolve_employee
from ..serializers import DepartmentCreateSerializer, DepartmentSerializer, DepartmentUpdateSerializer
from ..services import activate_department, create_department, deactivate_department, update_department


class DepartmentViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Department.objects.select_related("parent", "manager")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return DepartmentCreateSerializer
        if self.action in ("update", "partial_update"):
            return DepartmentUpdateSerializer
        return DepartmentSerializer

    def get_permissions(self):
        code = {
            "create": "employees.department.create",
            "update": "employees.department.update",
            "partial_update": "employees.department.update",
            "destroy": "employees.department.delete",
            "activate": "employees.department.update",
        }.get(self.action, "employees.department.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        if params.get("parent"):
            queryset = queryset.filter(parent__public_id=params["parent"])
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        parent = resolve_department(request.tenant, data.pop("parent_id", None))
        manager = resolve_employee(request.tenant, data.pop("manager_id", None))
        business = resolve_business(request.tenant)
        department = create_department(business=business, parent=parent, manager=manager, **data)
        return Response(DepartmentSerializer(department).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        if "parent_id" in data:
            data["parent"] = resolve_department(request.tenant, data.pop("parent_id"))
        if "manager_id" in data:
            data["manager"] = resolve_employee(request.tenant, data.pop("manager_id"))
        department = update_department(department=self.get_object(), **data)
        return Response(DepartmentSerializer(department).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        deactivate_department(department=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        department = activate_department(department=self.get_object())
        return Response(DepartmentSerializer(department).data)

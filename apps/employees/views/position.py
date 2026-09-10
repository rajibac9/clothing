"""
    GET/POST         /api/v1/job-positions/        ?is_active= ?department=
    GET/PATCH/DELETE /api/v1/job-positions/{id}/    DELETE deactivates, never a hard delete
    POST             /api/v1/job-positions/{id}/activate/
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import JobPosition
from ..resolvers import resolve_business, resolve_department
from ..serializers import JobPositionCreateSerializer, JobPositionSerializer, JobPositionUpdateSerializer
from ..services import activate_job_position, create_job_position, deactivate_job_position, update_job_position


class JobPositionViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = JobPosition.objects.select_related("department")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return JobPositionCreateSerializer
        if self.action in ("update", "partial_update"):
            return JobPositionUpdateSerializer
        return JobPositionSerializer

    def get_permissions(self):
        code = {
            "create": "employees.position.create",
            "update": "employees.position.update",
            "partial_update": "employees.position.update",
            "destroy": "employees.position.delete",
            "activate": "employees.position.update",
        }.get(self.action, "employees.position.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        if params.get("department"):
            queryset = queryset.filter(department__public_id=params["department"])
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        department = resolve_department(request.tenant, data.pop("department_id", None))
        business = resolve_business(request.tenant)
        position = create_job_position(business=business, department=department, **data)
        return Response(JobPositionSerializer(position).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        if "department_id" in data:
            data["department"] = resolve_department(request.tenant, data.pop("department_id"))
        position = update_job_position(position=self.get_object(), **data)
        return Response(JobPositionSerializer(position).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        deactivate_job_position(position=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        position = activate_job_position(position=self.get_object())
        return Response(JobPositionSerializer(position).data)

"""
    GET/POST         /api/v1/employees/        ?department= ?position= ?branch= ?warehouse= ?manager=
                                                 ?employment_type= ?employment_status= ?is_active=
                                                 ?search= ?ordering=
    GET/PATCH/DELETE /api/v1/employees/{id}/     DELETE only while no lifecycle event has happened yet
    POST             /api/v1/employees/{id}/activate/
    POST             /api/v1/employees/{id}/suspend/
    POST             /api/v1/employees/{id}/terminate/
    POST             /api/v1/employees/{id}/resign/
    POST             /api/v1/employees/{id}/retire/
    POST             /api/v1/employees/{id}/assign-branch/
    POST             /api/v1/employees/{id}/assign-warehouse/
    POST             /api/v1/employees/{id}/link-user/
    POST             /api/v1/employees/{id}/unlink-user/
    GET/POST         /api/v1/employees/{id}/addresses/
    GET/POST         /api/v1/employees/{id}/emergency-contacts/
    GET/POST         /api/v1/employees/{id}/documents/
    GET/POST         /api/v1/employees/{id}/compensation/    separately RBAC-gated (spec's own emphasis)

No arbitrary PATCH to `employment_status` (spec section 9) — every
lifecycle move goes through its own named action.
"""

from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.exceptions.exceptions import ApplicationError
from common.mixins import SuccessEnvelopeMixin

from ..models import Employee
from ..resolvers import resolve_branch, resolve_business, resolve_department, resolve_employee, resolve_position, resolve_user, resolve_warehouse
from ..serializers import (
    AssignBranchSerializer,
    AssignWarehouseSerializer,
    EmployeeAddressCreateSerializer,
    EmployeeAddressSerializer,
    EmployeeCompensationProfileCreateSerializer,
    EmployeeCompensationProfileSerializer,
    EmployeeCreateSerializer,
    EmployeeDetailSerializer,
    EmployeeDocumentCreateSerializer,
    EmployeeDocumentSerializer,
    EmployeeListSerializer,
    EmployeeUpdateSerializer,
    EmergencyContactCreateSerializer,
    EmergencyContactSerializer,
    LinkUserSerializer,
    ResignRetireEmployeeSerializer,
    TerminateEmployeeSerializer,
)
from ..services import (
    activate_employee,
    add_employee_address,
    add_employee_document,
    add_emergency_contact,
    assign_employee_branch,
    assign_employee_warehouse,
    create_compensation_profile,
    create_employee,
    link_employee_user,
    resign_employee,
    retire_employee,
    suspend_employee,
    terminate_employee,
    unlink_employee_user,
    update_employee,
)


class EmployeeViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Employee.objects.select_related("business", "user", "department", "position", "manager", "branch", "warehouse").prefetch_related(
        "addresses", "emergency_contacts", "documents"
    )
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["employee_number", "first_name", "last_name", "display_name", "email", "phone"]
    ordering_fields = ["created_at", "hire_date", "employee_number", "last_name"]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        if self.action == "create":
            return EmployeeCreateSerializer
        if self.action in ("update", "partial_update"):
            return EmployeeUpdateSerializer
        if self.action == "retrieve":
            return EmployeeDetailSerializer
        return EmployeeListSerializer

    def get_permissions(self):
        code = {
            "create": "employees.employee.create",
            "update": "employees.employee.update",
            "partial_update": "employees.employee.update",
            "destroy": "employees.employee.delete",
            "activate": "employees.employee.activate",
            "suspend": "employees.employee.suspend",
            "terminate": "employees.employee.terminate",
            "resign": "employees.employee.resign",
            "retire": "employees.employee.retire",
            "assign_branch": "employees.employee.update",
            "assign_warehouse": "employees.employee.update",
            "link_user": "employees.employee.update",
            "unlink_user": "employees.employee.update",
            "addresses": "employees.address.create" if self.request.method == "POST" else "employees.address.view",
            "emergency_contacts": "employees.emergency_contact.create" if self.request.method == "POST" else "employees.emergency_contact.view",
            "documents": "employees.document.upload" if self.request.method == "POST" else "employees.document.view",
            "compensation": "employees.compensation.create" if self.request.method == "POST" else "employees.compensation.view",
        }.get(self.action, "employees.employee.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        for field in ("department", "position", "branch", "warehouse", "manager"):
            if params.get(field):
                queryset = queryset.filter(**{f"{field}__public_id": params[field]})
        if params.get("employment_type"):
            queryset = queryset.filter(employment_type=params["employment_type"])
        if params.get("employment_status"):
            queryset = queryset.filter(employment_status=params["employment_status"])
        if params.get("is_active") is not None:
            queryset = queryset.filter(is_active=params["is_active"].lower() in ("true", "1", "yes"))
        return queryset

    def _resolve_relations(self, tenant, data):
        data["department"] = resolve_department(tenant, data.pop("department_id", None))
        data["position"] = resolve_position(tenant, data.pop("position_id", None))
        data["manager"] = resolve_employee(tenant, data.pop("manager_id", None))
        data["branch"] = resolve_branch(tenant, data.pop("branch_id", None))
        data["warehouse"] = resolve_warehouse(tenant, data.pop("warehouse_id", None))
        return data

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = self._resolve_relations(request.tenant, dict(serializer.validated_data))
        business = resolve_business(request.tenant)
        employee = create_employee(tenant=request.tenant, business=business, created_by=request.user, **data)
        return Response(EmployeeDetailSerializer(employee).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        if "department_id" in data:
            data["department"] = resolve_department(request.tenant, data.pop("department_id"))
        if "position_id" in data:
            data["position"] = resolve_position(request.tenant, data.pop("position_id"))
        if "manager_id" in data:
            data["manager"] = resolve_employee(request.tenant, data.pop("manager_id"))
        employee = update_employee(employee=self.get_object(), tenant=request.tenant, **data)
        return Response(EmployeeDetailSerializer(employee).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        employee = self.get_object()
        if employee.employment_status != "active" or employee.status_changed_at is not None:
            raise ApplicationError("Use the employee lifecycle actions instead of deleting a record with any history.")
        employee.delete()
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        employee = activate_employee(employee=self.get_object(), actor=request.user)
        return Response(EmployeeDetailSerializer(employee).data)

    @action(detail=True, methods=["post"])
    def suspend(self, request, public_id=None):
        employee = suspend_employee(employee=self.get_object(), actor=request.user)
        return Response(EmployeeDetailSerializer(employee).data)

    @action(detail=True, methods=["post"])
    def terminate(self, request, public_id=None):
        serializer = TerminateEmployeeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        employee = terminate_employee(employee=self.get_object(), actor=request.user, **serializer.validated_data)
        return Response(EmployeeDetailSerializer(employee).data)

    @action(detail=True, methods=["post"])
    def resign(self, request, public_id=None):
        serializer = ResignRetireEmployeeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        employee = resign_employee(employee=self.get_object(), actor=request.user, **serializer.validated_data)
        return Response(EmployeeDetailSerializer(employee).data)

    @action(detail=True, methods=["post"])
    def retire(self, request, public_id=None):
        serializer = ResignRetireEmployeeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        employee = retire_employee(employee=self.get_object(), actor=request.user, **serializer.validated_data)
        return Response(EmployeeDetailSerializer(employee).data)

    @action(detail=True, methods=["post"], url_path="assign-branch")
    def assign_branch(self, request, public_id=None):
        serializer = AssignBranchSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        branch = resolve_branch(request.tenant, serializer.validated_data["branch_id"])
        employee = assign_employee_branch(employee=self.get_object(), tenant=request.tenant, branch=branch)
        return Response(EmployeeDetailSerializer(employee).data)

    @action(detail=True, methods=["post"], url_path="assign-warehouse")
    def assign_warehouse(self, request, public_id=None):
        serializer = AssignWarehouseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        warehouse = resolve_warehouse(request.tenant, serializer.validated_data["warehouse_id"])
        employee = assign_employee_warehouse(employee=self.get_object(), tenant=request.tenant, warehouse=warehouse)
        return Response(EmployeeDetailSerializer(employee).data)

    @action(detail=True, methods=["post"], url_path="link-user")
    def link_user(self, request, public_id=None):
        serializer = LinkUserSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = resolve_user(serializer.validated_data["user_id"])
        employee = link_employee_user(employee=self.get_object(), user=user, tenant=request.tenant)
        return Response(EmployeeDetailSerializer(employee).data)

    @action(detail=True, methods=["post"], url_path="unlink-user")
    def unlink_user(self, request, public_id=None):
        employee = unlink_employee_user(employee=self.get_object())
        return Response(EmployeeDetailSerializer(employee).data)

    @action(detail=True, methods=["get", "post"])
    def addresses(self, request, public_id=None):
        employee = self.get_object()
        if request.method == "POST":
            serializer = EmployeeAddressCreateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            address = add_employee_address(employee=employee, **serializer.validated_data)
            return Response(EmployeeAddressSerializer(address).data, status=201)
        page = self.paginate_queryset(employee.addresses.all())
        return self.get_paginated_response(EmployeeAddressSerializer(page, many=True).data)

    @action(detail=True, methods=["get", "post"], url_path="emergency-contacts")
    def emergency_contacts(self, request, public_id=None):
        employee = self.get_object()
        if request.method == "POST":
            serializer = EmergencyContactCreateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            contact = add_emergency_contact(employee=employee, **serializer.validated_data)
            return Response(EmergencyContactSerializer(contact).data, status=201)
        page = self.paginate_queryset(employee.emergency_contacts.all())
        return self.get_paginated_response(EmergencyContactSerializer(page, many=True).data)

    @action(detail=True, methods=["get", "post"])
    def documents(self, request, public_id=None):
        employee = self.get_object()
        if request.method == "POST":
            serializer = EmployeeDocumentCreateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            document = add_employee_document(employee=employee, uploaded_by=request.user, **serializer.validated_data)
            return Response(EmployeeDocumentSerializer(document).data, status=201)
        page = self.paginate_queryset(employee.documents.all())
        return self.get_paginated_response(EmployeeDocumentSerializer(page, many=True).data)

    @action(detail=True, methods=["get", "post"])
    def compensation(self, request, public_id=None):
        employee = self.get_object()
        if request.method == "POST":
            serializer = EmployeeCompensationProfileCreateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            profile = create_compensation_profile(employee=employee, created_by=request.user, **serializer.validated_data)
            return Response(EmployeeCompensationProfileSerializer(profile).data, status=201)
        page = self.paginate_queryset(employee.compensation_profiles.all())
        return self.get_paginated_response(EmployeeCompensationProfileSerializer(page, many=True).data)

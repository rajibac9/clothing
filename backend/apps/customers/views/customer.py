"""
    GET/POST         /api/v1/customers/                ?customer_type= ?status= ?customer_group= ?country= ?city=
                                                         ?preferred_contact_method= ?created_from= ?created_to=
                                                         ?search= ?ordering=
    GET/PATCH/DELETE /api/v1/customers/{id}/             DELETE archives, never a hard delete
    POST             /api/v1/customers/{id}/activate/
    POST             /api/v1/customers/{id}/deactivate/
    POST             /api/v1/customers/{id}/suspend/
    POST             /api/v1/customers/{id}/archive/
    GET/POST         /api/v1/customers/{id}/addresses/  nested list/create

List uses `CustomerListSerializer` (lean, spec section 35); retrieve/
create/update use `CustomerSerializer` (fuller, with the sensitive-PII
bundle gated behind `customers.notes.view`) — see that module's own
docstring.

`?country=`/`?city=` filter by the customer's addresses, the same
address-derived-filter pattern `SupplierViewSet` already uses (Phase 09)
— Customer itself carries no address fields of its own.
"""

from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.engine import has_permission
from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import Customer
from ..serializers import (
    CustomerAddressSerializer,
    CustomerAddressWriteSerializer,
    CustomerCreateSerializer,
    CustomerListSerializer,
    CustomerSerializer,
    CustomerUpdateSerializer,
)
from ..services import (
    activate_customer,
    add_customer_address,
    archive_customer,
    create_customer,
    deactivate_customer,
    suspend_customer,
    update_customer,
)
from .resolvers import resolve_customer_group


class CustomerViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Customer.objects.select_related("tenant", "customer_group")
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = [
        "customer_number",
        "first_name",
        "middle_name",
        "last_name",
        "company_name",
        "email",
        "phone",
        "mobile_phone",
        "tax_number",
        "registration_number",
    ]
    ordering_fields = ["created_at", "updated_at", "customer_number", "first_name", "last_name", "company_name"]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        if self.action == "create":
            return CustomerCreateSerializer
        if self.action == "partial_update":
            return CustomerUpdateSerializer
        if self.action == "list":
            return CustomerListSerializer
        return CustomerSerializer

    def get_permissions(self):
        code = {
            "create": "customers.customer.create",
            "partial_update": "customers.customer.update",
            "destroy": "customers.customer.archive",
            "activate": "customers.customer.activate",
            "deactivate": "customers.customer.update",
            "suspend": "customers.customer.suspend",
            "archive": "customers.customer.archive",
            "addresses": "customers.address.view",
        }.get(self.action, "customers.customer.view")
        if self.action == "addresses" and self.request.method == "POST":
            code = "customers.address.create"
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("customer_type"):
            queryset = queryset.filter(customer_type=params["customer_type"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("customer_group"):
            queryset = queryset.filter(customer_group__public_id=params["customer_group"])
        if params.get("preferred_contact_method"):
            queryset = queryset.filter(preferred_contact_method=params["preferred_contact_method"])
        if params.get("country"):
            queryset = queryset.filter(addresses__country=params["country"], addresses__is_active=True)
        if params.get("city"):
            queryset = queryset.filter(addresses__city__iexact=params["city"], addresses__is_active=True)
        if params.get("created_from"):
            queryset = queryset.filter(created_at__gte=params["created_from"])
        if params.get("created_to"):
            queryset = queryset.filter(created_at__lte=params["created_to"])
        return queryset.distinct()

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        data["customer_group"] = resolve_customer_group(request.tenant, data.pop("customer_group_id", None))
        customer = create_customer(tenant=request.tenant, **data)
        return Response(CustomerSerializer(customer, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        customer = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)

        if "notes" in data and not has_permission(request.user, request.tenant, "customers.notes.update"):
            raise PermissionDenied("You do not have permission to update customer notes.")
        if "customer_group_id" in data:
            data["customer_group"] = resolve_customer_group(request.tenant, data.pop("customer_group_id"))

        customer = update_customer(customer=customer, **data)
        return Response(CustomerSerializer(customer, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        archive_customer(customer=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        customer = activate_customer(customer=self.get_object())
        return Response(CustomerSerializer(customer, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def deactivate(self, request, public_id=None):
        customer = deactivate_customer(customer=self.get_object())
        return Response(CustomerSerializer(customer, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def suspend(self, request, public_id=None):
        customer = suspend_customer(customer=self.get_object())
        return Response(CustomerSerializer(customer, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def archive(self, request, public_id=None):
        customer = archive_customer(customer=self.get_object())
        return Response(CustomerSerializer(customer, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["get", "post"])
    def addresses(self, request, public_id=None):
        customer = self.get_object()
        if request.method == "GET":
            queryset = customer.addresses.all()
            page = self.paginate_queryset(queryset)
            serializer = CustomerAddressSerializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        serializer = CustomerAddressWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        address = add_customer_address(customer=customer, **serializer.validated_data)
        return Response(CustomerAddressSerializer(address).data, status=201)

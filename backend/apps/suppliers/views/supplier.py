"""
    GET/POST         /api/v1/suppliers/                ?status= ?supplier_type= ?is_preferred= ?country= ?city= ?search= ?ordering=
    GET/PATCH/DELETE /api/v1/suppliers/{id}/            DELETE archives, never a hard delete
    POST             /api/v1/suppliers/{id}/activate/
    POST             /api/v1/suppliers/{id}/deactivate/
    POST             /api/v1/suppliers/{id}/suspend/
    GET/POST         /api/v1/suppliers/{id}/contacts/   nested list/create — see SupplierContactViewSet for
    GET/POST         /api/v1/suppliers/{id}/addresses/  retrieve/update/delete-by-id instead

`?country=`/`?city=` filter by the supplier's primary address, since
Supplier itself carries no address fields of its own (spec section 29).
"""

from django.db.models import Count, Q
from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import Supplier
from ..serializers import (
    SupplierContactSerializer,
    SupplierContactWriteSerializer,
    SupplierAddressSerializer,
    SupplierAddressWriteSerializer,
    SupplierCreateSerializer,
    SupplierSerializer,
    SupplierUpdateSerializer,
)
from ..services import SupplierAddressService, SupplierContactService, SupplierService


class SupplierViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = (
        Supplier.objects.select_related("tenant")
        .prefetch_related("contacts", "addresses")
        .annotate(product_count=Count("supplier_products", filter=Q(supplier_products__is_active=True), distinct=True))
    )
    serializer_class = SupplierSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["name", "code", "email", "phone", "tax_number", "registration_number"]
    ordering_fields = ["name", "code", "created_at"]
    ordering = ["name"]

    def get_serializer_class(self):
        if self.action == "create":
            return SupplierCreateSerializer
        if self.action in ("update", "partial_update"):
            return SupplierUpdateSerializer
        return SupplierSerializer

    def get_permissions(self):
        code = {
            "create": "suppliers.supplier.create",
            "update": "suppliers.supplier.update",
            "partial_update": "suppliers.supplier.update",
            "destroy": "suppliers.supplier.archive",
            "activate": "suppliers.supplier.activate",
            "deactivate": "suppliers.supplier.archive",
            "suspend": "suppliers.supplier.archive",
            "contacts": "suppliers.contact.view",
            "addresses": "suppliers.address.view",
        }.get(self.action, "suppliers.supplier.view")
        if self.action == "contacts" and self.request.method == "POST":
            code = "suppliers.contact.create"
        if self.action == "addresses" and self.request.method == "POST":
            code = "suppliers.address.create"
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("supplier_type"):
            queryset = queryset.filter(supplier_type=params["supplier_type"])
        if params.get("is_preferred") is not None:
            queryset = queryset.filter(is_preferred=params["is_preferred"].lower() in ("true", "1", "yes"))
        if params.get("country"):
            queryset = queryset.filter(addresses__country=params["country"], addresses__is_active=True)
        if params.get("city"):
            queryset = queryset.filter(addresses__city__iexact=params["city"], addresses__is_active=True)
        return queryset.distinct()

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        supplier = SupplierService.create_supplier(tenant=request.tenant, **serializer.validated_data)
        return Response(SupplierSerializer(supplier, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        supplier = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        supplier = SupplierService.update_supplier(supplier=supplier, **serializer.validated_data)
        return Response(SupplierSerializer(supplier, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        SupplierService.archive_supplier(supplier=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        supplier = SupplierService.activate_supplier(supplier=self.get_object())
        return Response(SupplierSerializer(supplier, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def deactivate(self, request, public_id=None):
        supplier = SupplierService.deactivate_supplier(supplier=self.get_object())
        return Response(SupplierSerializer(supplier, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def suspend(self, request, public_id=None):
        supplier = SupplierService.suspend_supplier(supplier=self.get_object())
        return Response(SupplierSerializer(supplier, context=self.get_serializer_context()).data)

    # -- Nested contacts/addresses (list + create only; retrieve/update/
    # delete-by-id live on their own top-level ViewSets) ------------------

    @action(detail=True, methods=["get", "post"])
    def contacts(self, request, public_id=None):
        supplier = self.get_object()
        if request.method == "GET":
            queryset = supplier.contacts.all()
            page = self.paginate_queryset(queryset)
            serializer = SupplierContactSerializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        serializer = SupplierContactWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        contact = SupplierContactService.add_contact(supplier=supplier, **serializer.validated_data)
        return Response(SupplierContactSerializer(contact).data, status=201)

    @action(detail=True, methods=["get", "post"])
    def addresses(self, request, public_id=None):
        supplier = self.get_object()
        if request.method == "GET":
            queryset = supplier.addresses.all()
            page = self.paginate_queryset(queryset)
            serializer = SupplierAddressSerializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        serializer = SupplierAddressWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        address = SupplierAddressService.add_address(supplier=supplier, **serializer.validated_data)
        return Response(SupplierAddressSerializer(address).data, status=201)

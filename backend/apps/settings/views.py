"""
API views — one thin section per scope (spec sections 58-59), every
write going through `services.py`. Every FK the client supplies arrives
as a `<field>_id` (`public_id`); resolved tenant/business-scoped HERE,
before the service ever sees a real object (Development Rule 12) — a
malformed or cross-tenant id is a clean 400/404, never a silent
cross-tenant write.
"""

from django.core.exceptions import ObjectDoesNotExist
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.engine import has_permission
from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext
from common.exceptions.exceptions import ApplicationError
from common.mixins import SuccessEnvelopeMixin

from . import selectors, services
from .models import Currency, DocumentPrefix, Store, StoreAPICredential
from .resolvers import resolve_business
from .serializers import (
    BusinessSettingsReadSerializer,
    BusinessSettingsWriteSerializer,
    CurrencySerializer,
    DocumentPrefixSerializer,
    DocumentPrefixWriteSerializer,
    DocumentSettingsSerializer,
    DocumentSettingsWriteSerializer,
    EcommerceSettingsSerializer,
    EcommerceSettingsWriteSerializer,
    POSSettingsSerializer,
    POSSettingsWriteSerializer,
    PurchaseSettingsSerializer,
    PurchaseSettingsWriteSerializer,
    SalesSettingsSerializer,
    SalesSettingsWriteSerializer,
    StoreCredentialCreatedSerializer,
    StoreCredentialSerializer,
    StoreSerializer,
    StoreUpdateSerializer,
    TaxSettingsSerializer,
    TaxSettingsWriteSerializer,
    UserPreferenceSerializer,
    UserPreferenceWriteSerializer,
)


class _SettingsSectionView(SuccessEnvelopeMixin, APIView):
    permission_code = "settings.setting.view"
    update_permission_code = "settings.setting.update"

    def get_permissions(self):
        code = self.update_permission_code if self.request.method == "PATCH" else self.permission_code
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def business(self, request):
        business = resolve_business(request.tenant)
        if business is None:
            raise ApplicationError("This tenant has no business profile configured yet.")
        return business


def _resolve_fk(model, public_id, *, tenant_field="tenant", tenant=None, business=None, label="Reference"):
    if public_id is None:
        return None
    lookup = {"public_id": public_id}
    lookup[tenant_field] = tenant if tenant_field == "tenant" else business
    try:
        return model.objects.get(**lookup)
    except ObjectDoesNotExist:
        raise NotFound(f"{label} was not found.")


class BusinessSettingsView(_SettingsSectionView):
    def get(self, request):
        return Response(BusinessSettingsReadSerializer(selectors.get_business_settings_view(request.tenant)).data)

    def patch(self, request):
        serializer = BusinessSettingsWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        fields = serializer.validated_data
        if "currency" in fields and not has_permission(request.user, request.tenant, "settings.setting.manage"):
            raise PermissionDenied("Changing the base currency requires the settings management permission.")
        business = self.business(request)
        try:
            services.update_business_profile(tenant=request.tenant, business=business, fields=fields, actor=request.user)
        except ApplicationError as exc:
            raise ValidationError(str(exc))
        return Response(BusinessSettingsReadSerializer(selectors.get_business_settings_view(request.tenant)).data)


class SalesSettingsView(_SettingsSectionView):
    def get(self, request):
        row = services.get_or_create_sales_settings(self.business(request))
        return Response(SalesSettingsSerializer(row).data)

    def patch(self, request):
        serializer = SalesSettingsWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        fields = dict(serializer.validated_data)
        business = self.business(request)
        if "default_customer_id" in fields:
            from apps.customers.models import Customer

            fields["default_customer"] = _resolve_fk(Customer, fields.pop("default_customer_id"), tenant=request.tenant, label="Default customer")
        try:
            row = services.update_sales_settings(tenant=request.tenant, business=business, fields=fields, actor=request.user)
        except ApplicationError as exc:
            raise ValidationError(str(exc))
        return Response(SalesSettingsSerializer(row).data)


class PurchaseSettingsView(_SettingsSectionView):
    def get(self, request):
        row = services.get_or_create_purchase_settings(self.business(request))
        return Response(PurchaseSettingsSerializer(row).data)

    def patch(self, request):
        serializer = PurchaseSettingsWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        fields = dict(serializer.validated_data)
        business = self.business(request)
        if "default_supplier_id" in fields:
            from apps.suppliers.models import Supplier

            fields["default_supplier"] = _resolve_fk(Supplier, fields.pop("default_supplier_id"), tenant=request.tenant, label="Default supplier")
        if "default_warehouse_id" in fields:
            from apps.warehouses.models import Warehouse

            fields["default_warehouse"] = _resolve_fk(Warehouse, fields.pop("default_warehouse_id"), tenant_field="business", business=business, label="Default warehouse")
        try:
            row = services.update_purchase_settings(tenant=request.tenant, business=business, fields=fields, actor=request.user)
        except ApplicationError as exc:
            raise ValidationError(str(exc))
        return Response(PurchaseSettingsSerializer(row).data)


class POSSettingsView(_SettingsSectionView):
    def _branch(self, request, business):
        branch_id = request.query_params.get("branch")
        if not branch_id:
            return None
        from apps.branches.models import Branch

        return _resolve_fk(Branch, branch_id, tenant_field="business", business=business, label="Branch")

    def get(self, request):
        business = self.business(request)
        branch = self._branch(request, business)
        row = services.resolve_pos_settings(business=business, branch=branch)
        return Response(POSSettingsSerializer(row).data)

    def patch(self, request):
        serializer = POSSettingsWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        fields = dict(serializer.validated_data)
        business = self.business(request)
        branch = self._branch(request, business)
        if "default_warehouse_id" in fields:
            from apps.warehouses.models import Warehouse

            fields["default_warehouse"] = _resolve_fk(Warehouse, fields.pop("default_warehouse_id"), tenant_field="business", business=business, label="Default warehouse")
        if "default_payment_method_id" in fields:
            from apps.payments.models import PaymentMethod

            public_id = fields.pop("default_payment_method_id")
            # Only system methods and this tenant's own: another tenant's id must
            # look exactly like an unknown one.
            usable = PaymentMethod.objects.filter(Q(tenant__isnull=True) | Q(tenant=request.tenant))
            method = usable.filter(public_id=public_id).first() if public_id else None
            if public_id and method is None:
                raise NotFound("Default payment method was not found.")
            fields["default_payment_method"] = method
        try:
            row = services.update_pos_settings(business=business, branch=branch, fields=fields)
        except ApplicationError as exc:
            raise ValidationError(str(exc))
        return Response(POSSettingsSerializer(row).data)


class TaxSettingsView(_SettingsSectionView):
    def get(self, request):
        row = services.get_or_create_tax_settings(self.business(request))
        return Response(TaxSettingsSerializer(row).data)

    def patch(self, request):
        serializer = TaxSettingsWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        row = services.update_tax_settings(tenant=request.tenant, business=self.business(request), fields=serializer.validated_data, actor=request.user)
        return Response(TaxSettingsSerializer(row).data)


class DocumentSettingsView(_SettingsSectionView):
    def _branch(self, request, business):
        branch_id = request.query_params.get("branch")
        if not branch_id:
            return None
        from apps.branches.models import Branch

        return _resolve_fk(Branch, branch_id, tenant_field="business", business=business, label="Branch")

    def get(self, request):
        business = self.business(request)
        branch = self._branch(request, business)
        row = services.resolve_document_settings(business=business, branch=branch)
        return Response(DocumentSettingsSerializer(row).data)

    def patch(self, request):
        serializer = DocumentSettingsWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        business = self.business(request)
        branch = self._branch(request, business)
        row = services.update_document_settings(business=business, branch=branch, fields=serializer.validated_data)
        return Response(DocumentSettingsSerializer(row).data)


class EcommerceSettingsView(_SettingsSectionView):
    def get(self, request):
        row = services.get_or_create_ecommerce_settings(self.business(request))
        return Response(EcommerceSettingsSerializer(row).data)

    def patch(self, request):
        serializer = EcommerceSettingsWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        row = services.update_ecommerce_settings(business=self.business(request), fields=serializer.validated_data)
        return Response(EcommerceSettingsSerializer(row).data)


class StoreListCreateView(_SettingsSectionView):
    def get_permissions(self):
        code = "settings.store.create" if self.request.method == "POST" else "settings.store.view"
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get(self, request):
        stores = Store.objects.for_tenant(request.tenant)
        return Response(StoreSerializer(stores, many=True).data)

    def post(self, request):
        serializer = StoreSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            store = services.create_store(business=self.business(request), **serializer.validated_data)
        except ApplicationError as exc:
            raise ValidationError(str(exc))
        return Response(StoreSerializer(store).data, status=201)


class StoreDetailView(_SettingsSectionView):
    def get_permissions(self):
        code = {"PATCH": "settings.store.update", "DELETE": "settings.store.delete"}.get(self.request.method, "settings.store.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def _get_store(self, request, store_id):
        return get_object_or_404(Store.objects.for_tenant(request.tenant), public_id=store_id)

    def get(self, request, store_id):
        return Response(StoreSerializer(self._get_store(request, store_id)).data)

    def patch(self, request, store_id):
        serializer = StoreUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        store = services.update_store(store=self._get_store(request, store_id), fields=serializer.validated_data)
        return Response(StoreSerializer(store).data)

    def delete(self, request, store_id):
        services.delete_store(store=self._get_store(request, store_id))
        return Response(status=204)


class StoreCredentialListCreateView(_SettingsSectionView):
    def get_permissions(self):
        code = "settings.store_credential.create" if self.request.method == "POST" else "settings.store_credential.view"
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def _get_store(self, request, store_id):
        return get_object_or_404(Store.objects.for_tenant(request.tenant), public_id=store_id)

    def get(self, request, store_id):
        store = self._get_store(request, store_id)
        return Response(StoreCredentialSerializer(store.api_credentials.all(), many=True).data)

    def post(self, request, store_id):
        store = self._get_store(request, store_id)
        credential, raw_secret = services.create_store_credential(store=store)
        data = StoreCredentialCreatedSerializer(credential).data
        data["secret"] = raw_secret
        return Response(data, status=201)


class StoreCredentialRevokeView(_SettingsSectionView):
    def get_permissions(self):
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission("settings.store_credential.manage")()]

    def post(self, request, store_id, credential_id):
        store = get_object_or_404(Store.objects.for_tenant(request.tenant), public_id=store_id)
        credential = get_object_or_404(StoreAPICredential, pk=credential_id, store=store)
        credential = services.revoke_store_credential(credential=credential, actor=request.user)
        return Response(StoreCredentialSerializer(credential).data)


class DocumentPrefixView(_SettingsSectionView):
    """spec sections 36-39 — sensitive (Development Rule: base-currency-
    style protection), gated behind `.manage` for BOTH read and write."""

    permission_code = "settings.setting.manage"
    update_permission_code = "settings.setting.manage"

    def get(self, request):
        rows = DocumentPrefix.objects.filter(business=self.business(request))
        return Response(DocumentPrefixSerializer(rows, many=True).data)

    def patch(self, request):
        serializer = DocumentPrefixWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        row = services.set_document_prefix(tenant=request.tenant, business=self.business(request), actor=request.user, **serializer.validated_data)
        return Response(DocumentPrefixSerializer(row).data)


class CurrencyListView(_SettingsSectionView):
    def get(self, request):
        return Response(CurrencySerializer(Currency.objects.filter(is_active=True), many=True).data)


class OnboardingStatusView(_SettingsSectionView):
    def get(self, request):
        return Response(selectors.get_onboarding_status(request.tenant))


class UserPreferenceView(SuccessEnvelopeMixin, APIView):
    """Self-scoped — no RBAC permission beyond tenant membership, same
    reasoning as apps.notifications' own preference endpoints (Phase 22):
    a personal UI preference is never a business-configuration decision."""

    permission_classes = [IsAuthenticated, HasTenantContext]

    def get(self, request):
        row = services.get_or_create_user_preference(tenant=request.tenant, user=request.user)
        return Response(UserPreferenceSerializer(row).data)

    def patch(self, request):
        serializer = UserPreferenceWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        row = services.update_user_preference(tenant=request.tenant, user=request.user, fields=serializer.validated_data)
        return Response(UserPreferenceSerializer(row).data)

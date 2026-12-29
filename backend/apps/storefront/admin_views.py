"""
For the admin app, with the usual staff login:

    GET/PATCH  /api/v1/settings/website/    the owner's choices for the website
    GET        /api/v1/shops/               platform administrators: every shop at a glance
"""

from types import SimpleNamespace

from django.db.models import Count, Max, Prefetch, Q
from rest_framework import generics, serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions.exceptions import ApplicationError
from common.mixins import SuccessEnvelopeMixin
from common.permissions import IsSuperAdmin

from apps.roles.permissions import HasRBACPermission
from apps.sales.models import SalesOrderStatus
from apps.settings.models import Store
from apps.settings.resolvers import resolve_business
from apps.tenants.models import Tenant
from apps.tenants.permissions import HasTenantContext

from . import website_settings
from .services.shop import Shop


class WebsiteSettingsView(SuccessEnvelopeMixin, APIView):
    def get_permissions(self):
        code = "settings.setting.update" if self.request.method == "PATCH" else "settings.setting.view"
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def _business(self):
        business = resolve_business(self.request.tenant)
        if business is None:
            raise ApplicationError("This tenant has no business profile configured yet.")
        return business

    def get(self, request):
        business = self._business()
        # The settings are edited before any website is connected, so there may be no Store yet.
        return Response(website_settings.describe(Shop(SimpleNamespace(business=business))))

    def patch(self, request):
        business = self._business()
        serializer = website_settings.WebsiteSettingsSerializer(data=request.data, context={"business": business})
        serializer.is_valid(raise_exception=True)
        website_settings.update(tenant=request.tenant, data=serializer.validated_data)
        business.refresh_from_db()
        return Response(website_settings.describe(Shop(SimpleNamespace(business=business))))


class ShopRowSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id")
    sites = serializers.SerializerMethodField()
    waiting_orders = serializers.IntegerField()
    online_orders = serializers.IntegerField()
    last_order_at = serializers.DateTimeField()

    class Meta:
        model = Tenant
        fields = ["id", "name", "email", "phone", "status", "created_at", "sites", "waiting_orders", "online_orders", "last_order_at"]

    def get_sites(self, tenant):
        profile = getattr(tenant, "business_profile", None)
        return [
            {"domain": s.domain, "is_active": s.is_active, "last_seen_at": s.last_seen_at} for s in (profile.connected_sites if profile else [])
        ]


class ShopListView(generics.ListAPIView):
    """Counts only: no shopper, no address. To work in a shop, switch to it."""

    permission_classes = [IsAuthenticated, IsSuperAdmin]
    serializer_class = ShopRowSerializer

    def get_queryset(self):
        orders = "storefront_onlineorder_set"
        waiting = Q(**{f"{orders}__accepted_at": None, f"{orders}__expired_at": None, f"{orders}__sales_order__status": SalesOrderStatus.CONFIRMED})
        sites = Store.objects.annotate(last_seen_at=Max("api_credentials__last_used_at")).order_by("domain")
        rows = Tenant.objects.all()
        term = self.request.query_params.get("search", "").replace("\x00", "").strip()
        if term:
            owners = Store.objects.filter(domain__icontains=term).values("business__tenant")
            rows = rows.filter(Q(name__icontains=term) | Q(email__icontains=term) | Q(pk__in=owners))
        return (
            rows.annotate(
                online_orders=Count(orders, distinct=True),
                waiting_orders=Count(orders, filter=waiting, distinct=True),
                last_order_at=Max(f"{orders}__created_at"),
            )
            .select_related("business_profile")
            .prefetch_related(Prefetch("business_profile__settings_store_set", queryset=sites, to_attr="connected_sites"))
            .order_by("-waiting_orders", "name")
        )

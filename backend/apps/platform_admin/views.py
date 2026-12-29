"""
For whoever runs the platform, never for a shop. No X-Tenant-ID here: these
look at the shops from outside.

    GET    /api/v1/platform/overview/
    GET    /api/v1/platform/shops/                          ?search= &status=
    POST   /api/v1/platform/shops/                          a new shop and its owner
    GET    /api/v1/platform/shops/<id>/
    POST   /api/v1/platform/shops/<id>/status/              active or suspended
    POST   /api/v1/platform/shops/<id>/owners/              one more owner, or a new link for one without a password
    GET    /api/v1/platform/shops/<id>/events/
    PATCH  /api/v1/platform/shops/<id>/couriers/<code>/
    GET    /api/v1/platform/couriers/<code>/addresses/      where this courier can collect: every shop's
"""

from django.conf import settings
from django.db import transaction
from django.http import Http404
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.mixins import SuccessEnvelopeMixin
from common.permissions import IsSuperAdmin

from apps.payments.providers.fonepay import account_of
from apps.products.models import Product
from apps.shipping.models import Courier
from apps.shipping.serializers import ShopCourierSerializer
from apps.shipping.services import couriers
from apps.shipping.views import change_courier, courier_rows
from apps.tenants.models import MembershipStatus

from . import selectors, services
from .models import PlatformEvent
from .serializers import EventSerializer, NewShopSerializer, OwnerSerializer, ShopRowSerializer, StatusSerializer

ONLY_US = [IsAuthenticated, IsSuperAdmin]


def _money(value):
    return f"{value:.2f}"


class OverviewView(SuccessEnvelopeMixin, APIView):
    permission_classes = ONLY_US

    def get(self, request):
        found = selectors.overview()
        sales, money, todo = found["sales"], found["money"], found["todo"]
        return Response(
            {
                **found,
                "sales": {
                    **sales,
                    "amount": _money(sales["amount"]),
                    "before": _money(sales["before"]),
                    "days": [{**d, "amount": _money(d["amount"])} for d in sales["days"]],
                },
                "best": [{**b, "amount": _money(b["amount"])} for b in found["best"]],
                "money": {**money, "with_couriers": _money(money["with_couriers"]), "to_pay": _money(money["to_pay"])},
                "todo": {**todo, "shops_to_pay": [{**s, "amount": _money(s["amount"])} for s in todo["shops_to_pay"]]},
                "events": EventSerializer(found["events"], many=True).data,
            }
        )


class ShopViewSet(SuccessEnvelopeMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    permission_classes = ONLY_US
    serializer_class = ShopRowSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"

    def get_queryset(self):
        rows = selectors.shops()
        if self.action != "list":
            return rows
        asked = self.request.query_params
        return selectors.find(rows, term=asked.get("search", ""), status=asked.get("status", ""))

    def _shown(self, public_id, **more):
        self.kwargs["public_id"] = public_id
        tenant = self.get_object()  # again: something about it has just changed
        return Response(
            {
                **self.get_serializer(tenant).data,
                "products": Product.objects.filter(tenant=tenant).count(),
                "team": tenant.memberships.filter(status=MembershipStatus.ACTIVE).count(),
                "pays_by_qr": account_of(tenant) is not None,
                "couriers_live": settings.COURIERS_LIVE,
                "couriers": ShopCourierSerializer(courier_rows(tenant), many=True, context={"request": self.request}).data,
                **more,
            }
        )

    def _checked(self, serializer):
        serializer = serializer(data=self.request.data)
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    def create(self, request):
        tenant, owner = services.add_shop(actor=request.user, **self._checked(NewShopSerializer))
        response = self._shown(str(tenant.public_id), told=services.tell_owner(owner, tenant))
        response.status_code = 201
        return response

    def retrieve(self, request, public_id=None):
        return self._shown(public_id)

    @action(detail=True, methods=["post"])
    def status(self, request, public_id=None):
        services.set_status(tenant=self.get_object(), actor=request.user, **self._checked(StatusSerializer))
        return self._shown(public_id)

    @action(detail=True, methods=["post"])
    def owners(self, request, public_id=None):
        tenant = self.get_object()
        owner = services.add_owner(tenant=tenant, actor=request.user, **self._checked(OwnerSerializer))
        return self._shown(public_id, told=services.tell_owner(owner, tenant))

    @action(detail=True, methods=["get"])
    def events(self, request, public_id=None):
        rows = PlatformEvent.objects.filter(tenant=self.get_object()).select_related("tenant", "actor")
        return self.get_paginated_response(EventSerializer(self.paginate_queryset(rows), many=True).data)

    @action(detail=True, methods=["patch"], url_path=r"couriers/(?P<code>\w+)")
    def couriers(self, request, public_id=None, code=None):
        tenant = self.get_object()
        with transaction.atomic():
            row = change_courier(request, tenant, code)
            said = [row["name"]]
            if "is_active" in request.data:
                said.append("on" if row["is_active"] else "off")
            if "pickup_address" in request.data:
                said.append(f"collects at {row['pickup_address'] or 'no address'}")
            services.record(PlatformEvent.Kind.COURIER, tenant=tenant, actor=request.user, note=", ".join(said))
        return Response(row)


class CourierAddressesView(SuccessEnvelopeMixin, APIView):
    permission_classes = ONLY_US

    def get(self, request, code):
        if code not in Courier.values:
            raise Http404
        return Response({"addresses": couriers.addresses(code)})

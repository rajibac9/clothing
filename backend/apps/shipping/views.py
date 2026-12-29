"""
For staff, with their usual login and permissions:

    GET    /api/v1/couriers/                          every courier, and whether this shop uses it
    PATCH  /api/v1/couriers/<code>/                   pickup address; on/off is for platform admins
    GET    /api/v1/couriers/<code>/branches/
    GET    /api/v1/couriers/<code>/addresses/         where they can collect; platform admins only
    POST   /api/v1/couriers/<code>/pickup/

    GET    /api/v1/shipments/?sales_order=<id>
    GET    /api/v1/shipments/options/?sales_order=<id>   what to fill in, and which branch fits
    POST   /api/v1/shipments/                         books a real parcel
    POST   /api/v1/shipments/<id>/check/              ask the courier now; an unsure one is looked for
    POST   /api/v1/shipments/<id>/hand-over/          the rider has it
    POST   /api/v1/shipments/<id>/settle/             after a lost answer
    POST   /api/v1/shipments/<id>/cancelled/          cancels it with the courier, or notes that staff did
"""

from django.conf import settings
from django.db import transaction
from django.http import Http404
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.generics import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.sales.models import SalesOrder
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from .models import Courier, Shipment, ShopCourier
from .serializers import SendSerializer, SettleSerializer, ShipmentSerializer, ShopCourierSerializer
from .services import couriers, parcels, places


class PermissionPerAction:
    permission_codes = {}
    default_permission = "sales.order.view"

    def get_permissions(self):
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(self.permission_codes.get(self.action, self.default_permission))()]


class CourierViewSet(PermissionPerAction, SuccessEnvelopeMixin, viewsets.ViewSet):
    lookup_field = "code"
    permission_codes = {"partial_update": "settings.setting.update", "pickup": "sales.fulfillment.post"}

    def _row(self, code):
        if code not in Courier.values:
            raise Http404
        return ShopCourier.objects.filter(tenant=self.request.tenant, courier=code).first() or ShopCourier(tenant=self.request.tenant, courier=code)

    def _shown(self, row):
        return ShopCourierSerializer(row, context={"request": self.request}).data

    def list(self, request):
        return Response({"live": settings.COURIERS_LIVE, "couriers": [self._shown(self._row(code)) for code in Courier.values]})

    @transaction.atomic
    def partial_update(self, request, code=None):
        self._row(code)  # 404 for a courier that doesn't exist
        ShopCourier.objects.get_or_create(tenant=request.tenant, courier=code)
        # one at a time: saving writes the whole row, and would undo a change made at the same moment
        row = ShopCourier.objects.select_for_update().get(tenant=request.tenant, courier=code)
        serializer = ShopCourierSerializer(row, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @action(detail=True, methods=["get"])
    def branches(self, request, code=None):
        self._row(code)
        return Response(
            {"branches": [{"name": b.name, "district": b.district, "usual_fee": b.fee} for b in couriers.branches(code)]}
        )

    @action(detail=True, methods=["get"])
    def addresses(self, request, code=None):
        self._row(code)
        if not request.user.is_superuser:
            raise PermissionDenied("Only the platform admin can see these: they are every shop's.")
        return Response({"addresses": couriers.addresses(code)})

    @action(detail=True, methods=["post"])
    def pickup(self, request, code=None):
        row = self._row(code)
        if row.pk is None:
            raise Http404
        row, said = couriers.ask_pickup(row)
        return Response({"message": said, **self._shown(row)})


class ShipmentViewSet(
    PermissionPerAction,
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Shipment.objects.select_related("sales_order", "tenant")
    serializer_class = ShipmentSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    permission_codes = {
        "create": "sales.fulfillment.create",
        "hand_over": "sales.fulfillment.post",
        "settle": "sales.fulfillment.create",
        "cancelled": "sales.fulfillment.cancel",
    }

    def _order(self, public_id):
        field = SendSerializer().fields["sales_order"]
        return get_object_or_404(SalesOrder.objects.for_tenant(self.request.tenant), public_id=field.run_validation(public_id))

    def _shown(self, shipment, status=200):
        return Response(self.get_serializer(shipment).data, status=status)

    def get_queryset(self):
        rows = super().get_queryset()
        order = self.request.query_params.get("sales_order")
        return rows.filter(sales_order=self._order(order)) if order else rows

    @action(detail=False, methods=["get"])
    def options(self, request):
        order = self._order(request.query_params.get("sales_order"))
        to = order.shipping_address_snapshot or {}
        # the fee they paid is for the area they chose, which is Pick & Drop's
        senders = sorted(parcels.senders(request.tenant), key=lambda s: not (to.get("branch") and s.courier == Courier.PICKNDROP))
        area = [to.get("tole") or to.get("address_line_1"), to.get("area"), to.get("municipality") or to.get("city"), to.get("district")]
        return Response(
            {
                "live": settings.COURIERS_LIVE,
                "problem": parcels.why_not_sendable(order),
                "cod_amount": str(parcels.cash_to_collect(order).quantize(parcels.CENT)),
                "charged_to_shopper": str(order.shipping_amount.quantize(parcels.CENT)),
                "name": to.get("recipient_name") or order.customer_name_snapshot,
                "phone": parcels.mobile(to.get("phone") or order.customer_phone_snapshot) or "",
                "area": ", ".join(dict.fromkeys(filter(None, area)))[:160],
                "pin": parcels.pin_of(order),
                "instruction": parcels.map_link(order),
                "landmark": (to.get("landmark") or to.get("address_line_2") or "")[:200],
                "couriers": [
                    {
                        "courier": s.courier,
                        "name": s.get_courier_display(),
                        "express": s.courier == Courier.PICKNDROP,
                        "suggestions": places.suggest(s.courier, to),
                    }
                    for s in senders
                ],
            }
        )

    def create(self, request):
        serializer = SendSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        shipment = parcels.send(order=self._order(serializer.validated_data["sales_order"]), actor=request.user, data=serializer.validated_data)
        return self._shown(shipment, status=201)

    @action(detail=True, methods=["post"])
    def check(self, request, public_id=None):
        return self._shown(parcels.check(self.get_object()))

    @action(detail=True, methods=["post"], url_path="hand-over")
    def hand_over(self, request, public_id=None):
        return self._shown(parcels.hand_over(shipment=self.get_object(), actor=request.user))

    @action(detail=True, methods=["post"])
    def settle(self, request, public_id=None):
        serializer = SettleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return self._shown(parcels.settle_unsure(shipment=self.get_object(), **serializer.validated_data))

    @action(detail=True, methods=["post"])
    def cancelled(self, request, public_id=None):
        return self._shown(parcels.mark_cancelled(shipment=self.get_object()))

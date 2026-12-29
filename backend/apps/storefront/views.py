"""
The website's API, called only by the site's own server (see authentication.py):

    GET   /api/v1/storefront/world/
    GET   /api/v1/storefront/pieces/                 every piece, short form
    GET   /api/v1/storefront/pieces/<slug>/
    GET   /api/v1/storefront/collections/
    GET   /api/v1/storefront/collections/<slug>/
    GET   /api/v1/storefront/stock/?piece=a,b,c      live, up to 24 pieces
    GET   /api/v1/storefront/health/                 what is hidden, and why
    GET   /api/v1/storefront/delivery-areas/         where a shopper can have it sent, and what that costs
    POST  /api/v1/storefront/checkout/quote/
    POST  /api/v1/storefront/checkout/email/send/
    POST  /api/v1/storefront/checkout/email/verify/
    POST  /api/v1/storefront/checkout/place/
    GET   /api/v1/storefront/orders/<uuid>/          the shopper's tracking page
    POST  /api/v1/storefront/orders/<uuid>/pay/      a QR code for what is to be paid now
    GET   /api/v1/storefront/orders/<uuid>/pay/      the same page, after asking Fonepay

And for staff, with their usual login and permissions:

    GET   /api/v1/online-orders/                     ?waiting=true  ?to_send=true  ?unpaid=true  ?to_return=true
    GET   /api/v1/online-orders/<id>/
    POST  /api/v1/online-orders/<id>/accept/
    POST  /api/v1/online-orders/<id>/decline/
"""

from django.db.models import F
from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.sales.models import SalesOrderStatus
from apps.shipping.models import Shipment, ShipmentState
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from .authentication import IsStore, StoreKeyAuthentication
from .models import OnlineOrder
from .serializers import OnlineOrderSerializer, PlaceOrderSerializer, QuoteSerializer, SendCodeSerializer, VerifyCodeSerializer
from .services import catalogue, email_codes, online_pay, orders
from .services.delivery import delivery_areas
from .services.quote import quote
from .services.shop import Shop
from .services.world import get_world

MAX_STOCK_PIECES = 24


class StoreView(APIView):
    """Base for the website's own calls. One envelope for everything, lists too."""

    authentication_classes = [StoreKeyAuthentication]
    permission_classes = [IsStore]

    @property
    def shop(self):
        return Shop(self.request.auth.store)

    def answer(self, data, status=200):
        if data is None:
            raise NotFound("Not found.")
        response = Response({"success": True, "message": "", "data": data}, status=status)
        response["Cache-Control"] = "no-store"
        return response

    def read(self, serializer_class):
        serializer = serializer_class(data=self.request.data)
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data


class WorldView(StoreView):
    def get(self, request):
        return self.answer(get_world(self.shop))


class PieceListView(StoreView):
    def get(self, request):
        return self.answer(catalogue.list_pieces(self.shop))


class PieceView(StoreView):
    def get(self, request, slug):
        return self.answer(catalogue.get_piece(self.shop, slug))


class CollectionListView(StoreView):
    def get(self, request):
        return self.answer(catalogue.list_collections(self.shop))


class CollectionView(StoreView):
    def get(self, request, slug):
        return self.answer(catalogue.get_collection(self.shop, slug))


class StockView(StoreView):
    def get(self, request):
        slugs = [s for s in request.query_params.get("piece", "").replace("\x00", "").split(",") if s][:MAX_STOCK_PIECES]
        return self.answer(catalogue.get_stock(self.shop, slugs) if slugs else {})


class HealthView(StoreView):
    def get(self, request):
        return self.answer(catalogue.health(self.shop))


class DeliveryAreasView(StoreView):
    def get(self, request):
        return self.answer(delivery_areas(self.shop))


class QuoteView(StoreView):
    def post(self, request):
        data = self.read(QuoteSerializer)
        return self.answer(quote(self.shop, lines=data["lines"], branch=data["branch"]))


class SendCodeView(StoreView):
    def post(self, request):
        data = self.read(SendCodeSerializer)
        shopper = request.headers.get("X-Shopper-IP", "")[:64]
        return self.answer(email_codes.send_code(store=request.auth.store, email=data["email"], shopper=shopper))


class VerifyCodeView(StoreView):
    def post(self, request):
        data = self.read(VerifyCodeSerializer)
        return self.answer(email_codes.verify_code(store=request.auth.store, email=data["email"], code=data["code"]))


class PlaceOrderView(StoreView):
    def post(self, request):
        data = self.read(PlaceOrderSerializer)
        email = email_codes.email_from_proof(store=request.auth.store, proof=data["email_proof"])
        online, created = orders.place_order(self.shop, email=email, data=data)
        return self.answer(orders.describe(online), status=201 if created else 200)


class OrderView(StoreView):
    def find(self, public_id):
        rows = OnlineOrder.objects.select_related("sales_order", "sales_order__payment", "tenant").prefetch_related("sales_order__lines")
        online = rows.filter(store=self.request.auth.store, public_id=public_id).first()
        if online is None:
            raise NotFound("Not found.")
        return online

    def get(self, request, public_id):
        return self.answer(orders.describe(self.find(public_id)))


class PayView(OrderView):
    """GET: did it arrive? POST: a QR code to pay with."""

    def get(self, request, public_id):
        online_pay.check(self.find(public_id))
        return self.answer(orders.describe(self.find(public_id)))

    def post(self, request, public_id):
        return self.answer(online_pay.describe_code(online_pay.start(self.find(public_id))))


class OnlineOrderViewSet(
    TenantScopedQuerySetMixin, SuccessEnvelopeMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    queryset = OnlineOrder.objects.select_related("sales_order", "sales_order__payment", "store").prefetch_related(
        "sales_order__lines", "sales_order__shipments"
    )
    serializer_class = OnlineOrderSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["sales_order__order_number", "sales_order__customer_name_snapshot", "email", "phone"]
    ordering_fields = ["created_at", "hold_expires_at"]
    ordering = ["-created_at"]

    def get_permissions(self):
        code = {"accept": "sales.order.confirm", "decline": "sales.order.cancel"}.get(self.action, "sales.order.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        rows = super().get_queryset()
        if self.request.query_params.get("waiting") == "true":
            rows = rows.filter(accepted_at__isnull=True, expired_at__isnull=True, sales_order__status=SalesOrderStatus.CONFIRMED).exclude(online_pay.UNPAID)
        if self.request.query_params.get("unpaid") == "true":
            rows = rows.filter(online_pay.UNPAID, accepted_at__isnull=True, expired_at__isnull=True, sales_order__status=SalesOrderStatus.CONFIRMED)
        if self.request.query_params.get("to_return") == "true":
            kept = F("sales_order__payment__amount_refunded")
            rows = rows.filter(sales_order__status=SalesOrderStatus.CANCELLED, sales_order__payment__amount_paid__gt=kept)
        if self.request.query_params.get("to_send") == "true":
            sent = Shipment.objects.filter(state__in=ShipmentState.active(), handed_over_at__isnull=False).values("sales_order")
            rows = rows.filter(accepted_at__isnull=False, sales_order__status__in=SalesOrderStatus.fulfillable_statuses()).exclude(sales_order__in=sent)
        return rows

    @action(detail=True, methods=["post"])
    def accept(self, request, public_id=None):
        return Response(self.get_serializer(orders.accept_order(online=self.get_object(), actor=request.user)).data)

    @action(detail=True, methods=["post"])
    def decline(self, request, public_id=None):
        return Response(self.get_serializer(orders.decline_order(online=self.get_object(), actor=request.user)).data)

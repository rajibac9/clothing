"""
    GET/POST         /api/v1/pos/carts/                ?session= ?status= ?customer=
    GET/PATCH/DELETE /api/v1/pos/carts/{id}/             DELETE cancels, never a hard delete
    GET/POST         /api/v1/pos/carts/{id}/items/
    PATCH/DELETE     /api/v1/pos/carts/{id}/items/{item_id}/
    POST             /api/v1/pos/carts/{id}/hold/
    POST             /api/v1/pos/carts/{id}/resume/
    POST             /api/v1/pos/carts/{id}/cancel/
    POST             /api/v1/pos/carts/{id}/checkout/

PRICE OVERRIDE / DISCOUNT PERMISSIONS (spec sections 18, 20-21):
supplying `unit_price_override` requires `sales.order.override_price`
(the EXACT Phase 12 permission, reused verbatim — spec section 20's own
explicit instruction, not a new `pos.override_price`); a non-zero
`discount_amount` requires `pos.discount.apply`. Both checked HERE, in
the view, before the service ever runs — the same field-level
write-permission pattern established for Customer notes (Phase 11,
Development Rule 42) and Sales price override (Phase 12).
"""

from django.shortcuts import get_object_or_404
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.engine import has_permission
from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import POSCart, POSCartItem
from ..serializers import (
    POSCartCreateSerializer,
    POSCartItemInputSerializer,
    POSCartItemSerializer,
    POSCartItemUpdateSerializer,
    POSCartSerializer,
    POSCartUpdateSerializer,
    POSCheckoutSerializer,
)
from ..services import (
    add_cart_item,
    cancel_cart,
    checkout_pos_cart,
    create_cart,
    hold_cart,
    remove_cart_item,
    resume_cart,
    update_cart,
    update_cart_item,
)
from .resolvers import resolve_customer, resolve_product_variant


class POSCartViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = POSCart.objects.select_related("session", "customer", "sales_order").prefetch_related("items__product", "items__variant")
    serializer_class = POSCartSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return POSCartCreateSerializer
        if self.action == "partial_update":
            return POSCartUpdateSerializer
        return POSCartSerializer

    def get_permissions(self):
        code = {
            "create": "pos.cart.create",
            "partial_update": "pos.cart.update",
            "destroy": "pos.cart.cancel",
            "items": "pos.cart.update",
            "item_detail": "pos.cart.update",
            "hold": "pos.cart.hold",
            "resume": "pos.cart.resume",
            "cancel": "pos.cart.cancel",
            "checkout": "pos.sale.create",
        }.get(self.action, "pos.cart.view")
        if self.action == "items" and self.request.method == "GET":
            code = "pos.cart.view"
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("session"):
            queryset = queryset.filter(session__public_id=params["session"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("customer"):
            queryset = queryset.filter(customer__public_id=params["customer"])
        return queryset

    def _check_item_permissions(self, request, data):
        if data.get("unit_price_override") is not None:
            if not has_permission(request.user, request.tenant, "sales.order.override_price"):
                raise PermissionDenied("You do not have permission to override the selling price.")
        if data.get("discount_amount"):
            if not has_permission(request.user, request.tenant, "pos.discount.apply"):
                raise PermissionDenied("You do not have permission to apply a discount.")

    def create(self, request, *args, **kwargs):
        from ..models import POSSession

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        customer = resolve_customer(request.tenant, data.pop("customer_id", None))
        session = get_object_or_404(POSSession.objects.for_tenant(request.tenant), public_id=data.pop("session_id"))
        cart = create_cart(tenant=request.tenant, session=session, customer=customer, created_by=request.user, **data)
        return Response(POSCartSerializer(cart, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        cart = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        if "customer_id" in data:
            data["customer"] = resolve_customer(request.tenant, data.pop("customer_id"))
        cart = update_cart(cart=cart, **data)
        return Response(POSCartSerializer(cart, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        cancel_cart(cart=self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["get", "post"])
    def items(self, request, public_id=None):
        cart = self.get_object()
        if request.method == "GET":
            return Response(POSCartItemSerializer(cart.items.all(), many=True).data)

        serializer = POSCartItemInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        self._check_item_permissions(request, data)
        product, variant = resolve_product_variant(request.tenant, data.pop("product_id", None), data.pop("variant_id", None))
        if data.get("unit_price_override") is not None:
            data["price_overridden_by"] = request.user
        item = add_cart_item(cart=cart, product=product, variant=variant, **data)
        return Response(POSCartItemSerializer(item).data, status=201)

    @action(detail=True, methods=["patch", "delete"], url_path="items/(?P<item_id>[0-9]+)")
    def item_detail(self, request, public_id=None, item_id=None):
        cart = self.get_object()
        item = get_object_or_404(POSCartItem, pk=item_id, cart=cart)

        if request.method == "DELETE":
            remove_cart_item(item=item)
            return Response(status=204)

        serializer = POSCartItemUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        self._check_item_permissions(request, data)
        if "unit_price_override" in data and data["unit_price_override"] is not None:
            data["price_overridden_by"] = request.user
        item = update_cart_item(item=item, **data)
        return Response(POSCartItemSerializer(item).data)

    @action(detail=True, methods=["post"])
    def hold(self, request, public_id=None):
        cart = hold_cart(cart=self.get_object())
        return Response(POSCartSerializer(cart, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def resume(self, request, public_id=None):
        cart = resume_cart(cart=self.get_object())
        return Response(POSCartSerializer(cart, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, public_id=None):
        cart = cancel_cart(cart=self.get_object())
        return Response(POSCartSerializer(cart, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def checkout(self, request, public_id=None):
        asked = POSCheckoutSerializer(data=request.data or {})
        asked.is_valid(raise_exception=True)
        cart, sales_order, fulfillment = checkout_pos_cart(
            cart=self.get_object(),
            actor=request.user,
            coupon_code=asked.validated_data.get("coupon_code") or None,
            tender_type=asked.validated_data.get("tender_type"),
        )
        from apps.payments.serializers import PaymentWithTransactionsSerializer
        from apps.sales.serializers import SalesOrderSerializer

        return Response(
            {
                "cart": POSCartSerializer(cart, context=self.get_serializer_context()).data,
                "sales_order": SalesOrderSerializer(sales_order, context=self.get_serializer_context()).data,
                "fulfillment_number": fulfillment.fulfillment_number,
                "payment": PaymentWithTransactionsSerializer(sales_order.payment, context=self.get_serializer_context()).data,
            },
            status=200,
        )

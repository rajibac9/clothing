"""
Orders from chats and calls, typed in by staff (services/chat_orders.py):

    GET   /api/v1/chat-orders/form/              areas with their fees, sources, ways to pay
    GET   /api/v1/chat-orders/lookup/?phone=     who it is, their last address, this week's orders
    POST  /api/v1/chat-orders/                   a confirmed order, with its stock reserved
"""

from decimal import Decimal

from django.db.models import Q
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.payments.models import PaymentMethod
from apps.roles.engine import has_permission
from apps.roles.permissions import HasRBACPermission
from apps.sales.models import OrderSource
from apps.sales.views.resolvers import resolve_product_variant
from apps.tenants.permissions import HasTenantContext

from .serializers import AddressSerializer, PhoneField
from .services import chat_orders

MONEY = {"max_digits": 12, "decimal_places": 2, "min_value": Decimal(0)}


class ChatAddressSerializer(AddressSerializer):
    landmark = serializers.CharField(max_length=160, required=False, allow_blank=True, default="")


class ChatLineSerializer(serializers.Serializer):
    product_id = serializers.UUIDField(required=False, allow_null=True)
    variant_id = serializers.UUIDField(required=False, allow_null=True)
    quantity = serializers.IntegerField(min_value=1, max_value=999)
    unit_price = serializers.DecimalField(**MONEY, required=False, allow_null=True, default=None)

    def validate(self, line):
        if not line.get("product_id") and not line.get("variant_id"):
            raise serializers.ValidationError("Choose a product.")
        return line


class ChatOrderSerializer(serializers.Serializer):
    request_key = serializers.UUIDField()
    source = serializers.ChoiceField(choices=OrderSource.by_hand())
    name = serializers.CharField(max_length=150)
    phone = PhoneField()
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    address = ChatAddressSerializer(required=False, allow_null=True, default=None)  # none: they collect it
    lines = ChatLineSerializer(many=True, allow_empty=False, max_length=50)
    delivery_fee = serializers.DecimalField(**MONEY, required=False, allow_null=True, default=None)
    discount = serializers.DecimalField(**MONEY, required=False, default=Decimal(0))
    paid_amount = serializers.DecimalField(**MONEY, required=False, default=Decimal(0))
    paid_with = serializers.UUIDField(required=False, allow_null=True, default=None)
    paid_reference = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    note = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    internal_note = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")

    def validate_name(self, value):
        return " ".join(value.split())

    def validate(self, data):
        if data["paid_amount"] > 0:
            usable = PaymentMethod.objects.filter(Q(tenant=self.context["tenant"]) | Q(tenant__isnull=True), is_active=True, requires_provider=False)
            data["paid_with"] = usable.exclude(code=chat_orders.COURIER_METHOD).filter(public_id=data["paid_with"]).first() if data["paid_with"] else None
            if data["paid_with"] is None:
                raise serializers.ValidationError({"paid_with": "Say how they paid."})
        return data


class ChatOrderViewSet(SuccessEnvelopeMixin, viewsets.ViewSet):
    def get_permissions(self):
        rbac = [HasRBACPermission(code)() for code in ("sales.order.create", "sales.order.confirm")]
        return [IsAuthenticated(), HasTenantContext(), *rbac]

    def _must_have(self, code, message):
        if not has_permission(self.request.user, self.request.tenant, code):
            raise PermissionDenied(message)

    @action(detail=False, methods=["get"])
    def form(self, request):
        return Response(chat_orders.form(chat_orders.shop_of(request.tenant)))

    @action(detail=False, methods=["get"])
    def lookup(self, request):
        return Response(chat_orders.look_up(request.tenant, PhoneField().run_validation(request.query_params.get("phone", ""))))

    def create(self, request):
        serializer = ChatOrderSerializer(data=request.data, context={"tenant": request.tenant})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if data["paid_amount"] > 0:
            self._must_have("payments.payment.process", "You may not record payments.")
        lines = [self._line(line) for line in data["lines"]]
        order, created = chat_orders.create_chat_order(chat_orders.shop_of(request.tenant), data=data, lines=lines, actor=request.user)
        answer = {"id": str(order.public_id), "order_number": order.order_number, "total_amount": str(order.total_amount)}
        return Response(answer, status=201 if created else 200)

    def _line(self, line):
        product, variant = resolve_product_variant(self.request.tenant, line.get("product_id"), line.get("variant_id"))
        row = {"product": product, "variant": variant, "quantity": Decimal(line["quantity"])}
        if line["unit_price"] is not None:
            self._must_have("sales.order.override_price", "You may not change the selling price.")
            row.update(unit_price=line["unit_price"], price_override_reason=chat_orders.PRICE_REASON, price_overridden_by=self.request.user)
        return row

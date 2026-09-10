"""
Input/output shapes for `POST /api/v1/promotions/validate/` (spec
sections 28, 64). Output deliberately exposes only what a client needs to
show a customer — no internal rejection reasons beyond a short human
string, no query internals (section 28's own "do not expose unnecessary
internal information").
"""

from decimal import Decimal

from rest_framework import serializers

from ..models import ChannelScope


class ValidateLineInputSerializer(serializers.Serializer):
    product_id = serializers.UUIDField()
    variant_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    quantity = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0.0001"))


class ValidatePromotionsInputSerializer(serializers.Serializer):
    lines = ValidateLineInputSerializer(many=True)
    customer_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    coupon_code = serializers.CharField(required=False, allow_blank=True, default="")
    branch_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    channel = serializers.ChoiceField(choices=ChannelScope.choices, required=False, default=ChannelScope.ALL)
    currency = serializers.CharField(max_length=3, required=False, allow_blank=True, default="")


class AppliedPromotionOutputSerializer(serializers.Serializer):
    promotion_id = serializers.UUIDField(source="promotion.public_id")
    promotion_name = serializers.CharField(source="promotion.name")
    coupon_code = serializers.SerializerMethodField()
    discount_amount = serializers.DecimalField(max_digits=14, decimal_places=4)

    def get_coupon_code(self, obj):
        return obj.coupon.code if obj.coupon else ""


class RejectedPromotionOutputSerializer(serializers.Serializer):
    promotion_id = serializers.UUIDField(source="promotion.public_id")
    promotion_name = serializers.CharField(source="promotion.name")
    reason = serializers.CharField()

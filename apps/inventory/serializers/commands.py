"""
Input-only serializers for the "command" endpoints (opening stock,
receive, adjust) — none of these map onto a ModelSerializer because none
of them directly create/update a model instance the client controls;
each one drives a service function instead (Development Rule 16-style
separation, applied to this app).
"""

from decimal import Decimal

from rest_framework import serializers


class _BaseStockCommandSerializer(serializers.Serializer):
    warehouse_id = serializers.UUIDField()
    product_id = serializers.UUIDField(required=False)
    variant_id = serializers.UUIDField(required=False)
    quantity = serializers.DecimalField(max_digits=16, decimal_places=4, min_value=Decimal("0.0001"))
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    occurred_at = serializers.DateTimeField(required=False, allow_null=True, default=None)
    idempotency_key = serializers.CharField(required=False, allow_blank=True, default="", max_length=100)

    def validate(self, attrs):
        if not attrs.get("product_id") and not attrs.get("variant_id"):
            raise serializers.ValidationError({"product_id": "Either product_id or variant_id is required."})
        return attrs


class OpeningStockSerializer(_BaseStockCommandSerializer):
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class ReceiveStockSerializer(_BaseStockCommandSerializer):
    reference_type = serializers.CharField(required=False, allow_blank=True, default="")
    reference_id = serializers.CharField(required=False, allow_blank=True, default="")
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class AdjustStockSerializer(_BaseStockCommandSerializer):
    direction = serializers.ChoiceField(choices=["in", "out"])
    reason = serializers.CharField(max_length=255)

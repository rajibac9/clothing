"""
`LoyaltyAccountSerializer` never exposes `points_balance`/`lifetime_
points_earned`/`lifetime_points_redeemed`/`current_tier` as WRITABLE —
they are read-only projections of the ledger (spec section 18). No
update serializer accepts them at all.
"""

from rest_framework import serializers

from ..models import LoyaltyAccount


class LoyaltyAccountSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    customer_id = serializers.UUIDField(source="customer.public_id", read_only=True)
    customer_name = serializers.CharField(source="customer.display_name", read_only=True)
    program_id = serializers.UUIDField(source="program.public_id", read_only=True)
    program_name = serializers.CharField(source="program.name", read_only=True)
    current_tier_id = serializers.UUIDField(source="current_tier.public_id", read_only=True, allow_null=True)
    current_tier_name = serializers.CharField(source="current_tier.name", read_only=True, default=None)

    class Meta:
        model = LoyaltyAccount
        fields = [
            "id", "customer_id", "customer_name", "program_id", "program_name", "account_number", "status",
            "current_tier_id", "current_tier_name", "points_balance", "lifetime_points_earned",
            "lifetime_points_redeemed", "joined_at", "last_activity_at", "created_at", "updated_at",
        ]
        read_only_fields = fields


class EnrollCustomerSerializer(serializers.Serializer):
    program_id = serializers.UUIDField()


class AdjustPointsSerializer(serializers.Serializer):
    points = serializers.IntegerField()
    reason = serializers.CharField(max_length=255)
    is_bonus = serializers.BooleanField(required=False, default=False)

    def validate_points(self, value):
        if value == 0:
            raise serializers.ValidationError("Points cannot be zero.")
        return value


class RedeemPointsSerializer(serializers.Serializer):
    points = serializers.IntegerField(min_value=1)
    sales_order_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    override = serializers.BooleanField(required=False, default=False)


class ValidateRedemptionSerializer(serializers.Serializer):
    account_id = serializers.UUIDField()
    points = serializers.IntegerField(min_value=1)
    sales_order_id = serializers.UUIDField(required=False, allow_null=True, default=None)

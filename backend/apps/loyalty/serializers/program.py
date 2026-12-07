from rest_framework import serializers

from ..models import LoyaltyProgram


class LoyaltyProgramSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)

    class Meta:
        model = LoyaltyProgram
        fields = [
            "id", "name", "code", "description", "is_active", "points_name", "currency",
            "points_per_currency_unit", "redemption_value_per_point", "minimum_points_to_redeem",
            "maximum_redemption_percent", "points_expiry_enabled", "points_expiry_days",
            "created_at", "updated_at",
        ]
        read_only_fields = fields


class LoyaltyProgramCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200)
    code = serializers.CharField(max_length=50)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    points_name = serializers.CharField(max_length=50, required=False, default="Points")
    currency = serializers.CharField(max_length=3)
    points_per_currency_unit = serializers.DecimalField(max_digits=10, decimal_places=4, required=False, default="1")
    redemption_value_per_point = serializers.DecimalField(max_digits=10, decimal_places=6, required=False, default="0.01")
    minimum_points_to_redeem = serializers.IntegerField(required=False, default=0, min_value=0)
    maximum_redemption_percent = serializers.DecimalField(max_digits=5, decimal_places=2, required=False, allow_null=True, default=None)
    points_expiry_enabled = serializers.BooleanField(required=False, default=False)
    points_expiry_days = serializers.IntegerField(required=False, allow_null=True, default=None, min_value=1)


class LoyaltyProgramUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    points_name = serializers.CharField(max_length=50, required=False)
    points_per_currency_unit = serializers.DecimalField(max_digits=10, decimal_places=4, required=False)
    redemption_value_per_point = serializers.DecimalField(max_digits=10, decimal_places=6, required=False)
    minimum_points_to_redeem = serializers.IntegerField(required=False, min_value=0)
    maximum_redemption_percent = serializers.DecimalField(max_digits=5, decimal_places=2, required=False, allow_null=True)
    points_expiry_enabled = serializers.BooleanField(required=False)
    points_expiry_days = serializers.IntegerField(required=False, allow_null=True, min_value=1)

from rest_framework import serializers

from ..models import LoyaltyTier


class LoyaltyTierSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    program_id = serializers.UUIDField(source="program.public_id", read_only=True)

    class Meta:
        model = LoyaltyTier
        fields = ["id", "program_id", "name", "code", "description", "minimum_lifetime_points", "points_multiplier", "sort_order", "is_active", "created_at", "updated_at"]
        read_only_fields = fields


class LoyaltyTierCreateSerializer(serializers.Serializer):
    program_id = serializers.UUIDField()
    name = serializers.CharField(max_length=100)
    code = serializers.CharField(max_length=32)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    minimum_lifetime_points = serializers.IntegerField(required=False, default=0, min_value=0)
    points_multiplier = serializers.DecimalField(max_digits=5, decimal_places=2, required=False, default="1.00")
    sort_order = serializers.IntegerField(required=False, default=0, min_value=0)


class LoyaltyTierUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    minimum_lifetime_points = serializers.IntegerField(required=False, min_value=0)
    points_multiplier = serializers.DecimalField(max_digits=5, decimal_places=2, required=False)
    sort_order = serializers.IntegerField(required=False, min_value=0)
    is_active = serializers.BooleanField(required=False)

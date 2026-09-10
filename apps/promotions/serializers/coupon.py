from rest_framework import serializers

from ..models import CouponCode


class CouponCodeSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    promotion_id = serializers.UUIDField(source="promotion.public_id", read_only=True)
    promotion_name = serializers.CharField(source="promotion.name", read_only=True)

    class Meta:
        model = CouponCode
        fields = [
            "id", "promotion_id", "promotion_name", "code",
            "usage_limit", "usage_limit_per_customer", "usage_count",
            "starts_at", "expires_at", "is_active", "created_at", "updated_at",
        ]
        read_only_fields = fields


class CouponCodeCreateSerializer(serializers.Serializer):
    promotion_id = serializers.UUIDField()
    code = serializers.CharField(max_length=50)
    usage_limit = serializers.IntegerField(required=False, allow_null=True, default=None, min_value=1)
    usage_limit_per_customer = serializers.IntegerField(required=False, allow_null=True, default=None, min_value=1)
    starts_at = serializers.DateTimeField(required=False, allow_null=True, default=None)
    expires_at = serializers.DateTimeField(required=False, allow_null=True, default=None)


class CouponCodeUpdateSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=50, required=False)
    usage_limit = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    usage_limit_per_customer = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    starts_at = serializers.DateTimeField(required=False, allow_null=True)
    expires_at = serializers.DateTimeField(required=False, allow_null=True)

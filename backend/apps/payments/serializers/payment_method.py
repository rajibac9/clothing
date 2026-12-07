from rest_framework import serializers

from ..models import PaymentMethod


class PaymentMethodSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)

    class Meta:
        model = PaymentMethod
        fields = [
            "id",
            "name",
            "code",
            "method_type",
            "description",
            "is_active",
            "requires_provider",
            "is_system",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class PaymentMethodCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    code = serializers.CharField(max_length=30)
    method_type = serializers.CharField(max_length=30)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    requires_provider = serializers.BooleanField(required=False, default=False)


class PaymentMethodUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, required=False)
    code = serializers.CharField(max_length=30, required=False)
    method_type = serializers.CharField(max_length=30, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    requires_provider = serializers.BooleanField(required=False)

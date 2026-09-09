from rest_framework import serializers

from ..models import PaymentProvider


class PaymentProviderSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)

    class Meta:
        model = PaymentProvider
        fields = [
            "id",
            "name",
            "code",
            "provider_type",
            "configuration_reference",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class PaymentProviderCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    code = serializers.CharField(max_length=30)
    provider_type = serializers.CharField(max_length=50)
    configuration_reference = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class PaymentProviderUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, required=False)
    code = serializers.CharField(max_length=30, required=False)
    provider_type = serializers.CharField(max_length=50, required=False)
    configuration_reference = serializers.CharField(max_length=255, required=False, allow_blank=True)

from rest_framework import serializers

from ..models import ReturnReason


class ReturnReasonSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)

    class Meta:
        model = ReturnReason
        fields = ["id", "name", "code", "description", "is_active", "is_system", "created_at", "updated_at"]
        read_only_fields = fields


class ReturnReasonCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    code = serializers.CharField(max_length=32)
    description = serializers.CharField(required=False, allow_blank=True, default="")


class ReturnReasonUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, required=False)
    code = serializers.CharField(max_length=32, required=False)
    description = serializers.CharField(required=False, allow_blank=True)

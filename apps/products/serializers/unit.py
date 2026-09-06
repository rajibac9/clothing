from rest_framework import serializers

from ..models import Unit


class UnitSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    is_custom = serializers.SerializerMethodField()

    class Meta:
        model = Unit
        fields = ["id", "name", "code", "symbol", "decimal_precision", "is_system", "is_custom", "is_active", "created_at", "updated_at"]
        read_only_fields = ["id", "code", "is_system", "is_custom", "created_at", "updated_at"]

    def get_is_custom(self, obj):
        return obj.tenant_id is not None


class UnitCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    code = serializers.CharField(max_length=20)
    symbol = serializers.CharField(max_length=10, required=False, allow_blank=True, default="")
    decimal_precision = serializers.IntegerField(required=False, min_value=0, max_value=6, default=0)


class UnitUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, required=False)
    symbol = serializers.CharField(max_length=10, required=False, allow_blank=True)
    decimal_precision = serializers.IntegerField(required=False, min_value=0, max_value=6)
    is_active = serializers.BooleanField(required=False)

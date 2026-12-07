from rest_framework import serializers

from ..models import InventorySettings


class InventorySettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = InventorySettings
        fields = ["default_allow_negative_stock", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]


class InventorySettingsWriteSerializer(serializers.Serializer):
    default_allow_negative_stock = serializers.BooleanField(required=False)

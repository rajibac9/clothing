from rest_framework import serializers

from ..models import POSRegister


class POSRegisterSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    branch_id = serializers.UUIDField(source="branch.public_id", read_only=True)
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    warehouse_id = serializers.UUIDField(source="warehouse.public_id", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)

    class Meta:
        model = POSRegister
        fields = [
            "id",
            "name",
            "code",
            "description",
            "device_identifier",
            "branch_id",
            "branch_name",
            "warehouse_id",
            "warehouse_name",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class POSRegisterCreateSerializer(serializers.Serializer):
    branch_id = serializers.UUIDField()
    warehouse_id = serializers.UUIDField()
    name = serializers.CharField(max_length=100)
    code = serializers.CharField(max_length=20)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    device_identifier = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")


class POSRegisterUpdateSerializer(serializers.Serializer):
    branch_id = serializers.UUIDField(required=False)
    warehouse_id = serializers.UUIDField(required=False)
    name = serializers.CharField(max_length=100, required=False)
    code = serializers.CharField(max_length=20, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    device_identifier = serializers.CharField(max_length=100, required=False, allow_blank=True)

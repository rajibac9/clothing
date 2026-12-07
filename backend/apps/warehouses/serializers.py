from rest_framework import serializers

from .models import Warehouse


class WarehouseSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    branch_id = serializers.SerializerMethodField()

    class Meta:
        model = Warehouse
        fields = [
            "id",
            "branch_id",
            "name",
            "code",
            "warehouse_type",
            "description",
            "address_line_1",
            "address_line_2",
            "city",
            "state_province",
            "postal_code",
            "country",
            "is_active",
            "is_default",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "branch_id", "code", "created_at", "updated_at"]

    def get_branch_id(self, obj):
        return str(obj.branch.public_id) if obj.branch_id else None


class WarehouseCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255)
    code = serializers.CharField(max_length=20, required=False)
    branch_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    warehouse_type = serializers.ChoiceField(choices=Warehouse._meta.get_field("warehouse_type").choices, required=False)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    address_line_1 = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    address_line_2 = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    city = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    state_province = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    postal_code = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    country = serializers.CharField(max_length=2, required=False, allow_blank=True, default="")
    is_default = serializers.BooleanField(required=False, default=False)


class WarehouseUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255, required=False)
    branch_id = serializers.UUIDField(required=False, allow_null=True)
    warehouse_type = serializers.ChoiceField(choices=Warehouse._meta.get_field("warehouse_type").choices, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    address_line_1 = serializers.CharField(max_length=255, required=False, allow_blank=True)
    address_line_2 = serializers.CharField(max_length=255, required=False, allow_blank=True)
    city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    state_province = serializers.CharField(max_length=100, required=False, allow_blank=True)
    postal_code = serializers.CharField(max_length=20, required=False, allow_blank=True)
    country = serializers.CharField(max_length=2, required=False, allow_blank=True)
    is_active = serializers.BooleanField(required=False)
    is_default = serializers.BooleanField(
        required=False, help_text="Set true to atomically promote this warehouse to the business's default."
    )

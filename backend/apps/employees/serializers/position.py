from rest_framework import serializers

from ..models import JobPosition


class JobPositionSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    department_id = serializers.UUIDField(source="department.public_id", read_only=True, allow_null=True)
    department_name = serializers.CharField(source="department.name", read_only=True, allow_null=True)

    class Meta:
        model = JobPosition
        fields = ["id", "name", "code", "description", "level", "department_id", "department_name", "is_active", "created_at", "updated_at"]
        read_only_fields = fields


class JobPositionCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150)
    code = serializers.CharField(max_length=32)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    level = serializers.IntegerField(required=False, allow_null=True, min_value=0)
    department_id = serializers.UUIDField(required=False, allow_null=True)


class JobPositionUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150, required=False)
    code = serializers.CharField(max_length=32, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    level = serializers.IntegerField(required=False, allow_null=True, min_value=0)
    department_id = serializers.UUIDField(required=False, allow_null=True)

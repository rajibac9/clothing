from rest_framework import serializers

from ..models import AttributeDataType, AttributeDefinition


class AttributeDefinitionSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)

    class Meta:
        model = AttributeDefinition
        fields = [
            "id",
            "name",
            "code",
            "data_type",
            "unit_label",
            "choices",
            "is_required",
            "is_filterable",
            "is_variant_attribute",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "code", "created_at", "updated_at"]


class AttributeDefinitionCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    code = serializers.SlugField(max_length=100, required=False)
    data_type = serializers.ChoiceField(choices=AttributeDataType.choices)
    unit_label = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    choices = serializers.ListField(child=serializers.CharField(), required=False, default=list)
    is_required = serializers.BooleanField(required=False, default=False)
    is_filterable = serializers.BooleanField(required=False, default=False)
    is_variant_attribute = serializers.BooleanField(required=False, default=False)


class AttributeDefinitionUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, required=False)
    unit_label = serializers.CharField(max_length=20, required=False, allow_blank=True)
    choices = serializers.ListField(child=serializers.CharField(), required=False)
    is_required = serializers.BooleanField(required=False)
    is_filterable = serializers.BooleanField(required=False)
    is_variant_attribute = serializers.BooleanField(required=False)
    is_active = serializers.BooleanField(required=False)

from rest_framework import serializers

from ..models import AttributeOption


class AttributeOptionSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    attribute_id = serializers.SerializerMethodField()
    attribute_code = serializers.CharField(source="attribute.code", read_only=True)

    class Meta:
        model = AttributeOption
        fields = ["id", "attribute_id", "attribute_code", "value", "code", "sort_order", "is_active", "created_at", "updated_at"]
        read_only_fields = ["id", "attribute_id", "attribute_code", "code", "created_at", "updated_at"]

    def get_attribute_id(self, obj):
        return str(obj.attribute.public_id)


class AttributeOptionCreateSerializer(serializers.Serializer):
    attribute_id = serializers.UUIDField()
    value = serializers.CharField(max_length=100)
    code = serializers.SlugField(max_length=100, required=False)
    sort_order = serializers.IntegerField(required=False, default=0)


class AttributeOptionUpdateSerializer(serializers.Serializer):
    value = serializers.CharField(max_length=100, required=False)
    sort_order = serializers.IntegerField(required=False)
    is_active = serializers.BooleanField(required=False)

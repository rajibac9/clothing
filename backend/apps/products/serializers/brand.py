from rest_framework import serializers

from ..models import Brand


class BrandSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)

    class Meta:
        model = Brand
        fields = ["id", "name", "slug", "description", "logo", "website", "is_active", "created_at", "updated_at"]
        read_only_fields = ["id", "slug", "created_at", "updated_at"]


class BrandCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150)
    slug = serializers.SlugField(max_length=170, required=False)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    logo = serializers.URLField(required=False, allow_blank=True, default="")
    website = serializers.URLField(required=False, allow_blank=True, default="")


class BrandUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    logo = serializers.URLField(required=False, allow_blank=True)
    website = serializers.URLField(required=False, allow_blank=True)
    is_active = serializers.BooleanField(required=False)

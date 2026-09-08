from rest_framework import serializers

from ..models import SupplierContact


class SupplierContactSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)
    supplier_id = serializers.UUIDField(source="supplier.public_id", read_only=True)

    class Meta:
        model = SupplierContact
        fields = [
            "id",
            "supplier_id",
            "first_name",
            "last_name",
            "job_title",
            "department",
            "email",
            "phone",
            "mobile",
            "notes",
            "is_primary",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class SupplierContactWriteSerializer(serializers.Serializer):
    """Shared shape for create and update — a create call requires
    `first_name`; an update call treats every field as optional (the
    view passes `partial=True`)."""

    first_name = serializers.CharField(max_length=100, required=False)
    last_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    job_title = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    department = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    mobile = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    is_primary = serializers.BooleanField(required=False, default=False)
    is_active = serializers.BooleanField(required=False)

    def validate(self, attrs):
        if not self.partial and not attrs.get("first_name"):
            raise serializers.ValidationError({"first_name": "This field is required."})
        return attrs

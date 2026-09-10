from rest_framework import serializers

from ..models import ExpenseAttachment


class ExpenseAttachmentSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)
    uploaded_by_email = serializers.SerializerMethodField()

    class Meta:
        model = ExpenseAttachment
        fields = ["id", "file_url", "file_name", "file_type", "file_size", "description", "uploaded_by_email", "created_at"]
        read_only_fields = fields

    def get_uploaded_by_email(self, obj):
        return obj.uploaded_by.email if obj.uploaded_by_id else None


class ExpenseAttachmentCreateSerializer(serializers.Serializer):
    file_url = serializers.URLField(max_length=500)
    file_name = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    file_type = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    file_size = serializers.IntegerField(required=False, allow_null=True, min_value=0, default=None)
    description = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")

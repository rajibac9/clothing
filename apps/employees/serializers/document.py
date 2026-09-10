from rest_framework import serializers

from ..models import EmployeeDocument


class EmployeeDocumentSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)
    uploaded_by_email = serializers.SerializerMethodField()

    class Meta:
        model = EmployeeDocument
        fields = ["id", "document_type", "title", "file_url", "file_name", "file_type", "file_size", "expiry_date", "notes", "uploaded_by_email", "created_at"]
        read_only_fields = fields

    def get_uploaded_by_email(self, obj):
        return obj.uploaded_by.email if obj.uploaded_by_id else None


class EmployeeDocumentCreateSerializer(serializers.Serializer):
    document_type = serializers.ChoiceField(choices=EmployeeDocument._meta.get_field("document_type").choices, required=False, default="other")
    title = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    file_url = serializers.URLField(max_length=500)
    file_name = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    file_type = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    file_size = serializers.IntegerField(required=False, allow_null=True, min_value=0, default=None)
    expiry_date = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="")

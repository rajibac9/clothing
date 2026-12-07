"""
Read-facing shapes (spec section 86) — never an internal storage path
(spec section 34). Write paths are mostly plain multipart form fields
handled directly in `views.py` (a `File` upload is never JSON), except
`DocumentUpdateSerializer` for the handful of PATCH-able `Document`
fields.
"""

from rest_framework import serializers

from .models import Attachment, Document, StorageUsage
from .selectors import preview_payload


class FilePreviewSerializer(serializers.Serializer):
    """spec section 48 — metadata only, never bytes."""

    filename = serializers.CharField()
    mime_type = serializers.CharField()
    size = serializers.IntegerField()
    created_at = serializers.DateTimeField()
    width = serializers.IntegerField(required=False, allow_null=True)
    height = serializers.IntegerField(required=False, allow_null=True)
    thumbnail_url = serializers.CharField(required=False, allow_null=True)
    url = serializers.CharField(required=False, allow_null=True)


class DocumentSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="public_id", read_only=True)
    file = serializers.SerializerMethodField()

    class Meta:
        model = Document
        fields = [
            "id", "document_type", "title", "description", "status",
            "reference_number", "entity_type", "entity_id", "file",
            "created_at", "updated_at", "finalized_at", "archived_at",
        ]
        read_only_fields = fields

    def get_file(self, obj):
        return preview_payload(obj.file)


class DocumentUpdateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=255, required=False)
    description = serializers.CharField(required=False, allow_blank=True)


class AttachmentSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)
    file = serializers.SerializerMethodField()

    class Meta:
        model = Attachment
        fields = ["id", "label", "file", "created_at"]
        read_only_fields = fields

    def get_file(self, obj):
        return preview_payload(obj.file)


class StorageUsageSerializer(serializers.ModelSerializer):
    percent_used = serializers.FloatField(read_only=True)

    class Meta:
        model = StorageUsage
        fields = ["bytes_used", "quota_bytes", "percent_used"]
        read_only_fields = fields

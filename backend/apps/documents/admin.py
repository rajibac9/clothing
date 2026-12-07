from django.contrib import admin

from .models import Attachment, Document, DocumentFile, File, StorageUsage


@admin.register(File)
class FileAdmin(admin.ModelAdmin):
    list_display = ["public_id", "tenant", "original_filename", "mime_type", "file_size", "visibility", "status", "created_at"]
    list_filter = ["visibility", "status", "role"]
    search_fields = ["original_filename", "storage_key", "checksum"]
    readonly_fields = [f.name for f in File._meta.fields]

    def has_add_permission(self, request):
        return False  # every row is server-created (see services.py)


@admin.register(Document)
class DocumentAdmin(admin.ModelAdmin):
    list_display = ["public_id", "tenant", "document_type", "title", "status", "reference_number", "created_at"]
    list_filter = ["document_type", "status"]
    search_fields = ["title", "reference_number"]


admin.site.register(DocumentFile)
admin.site.register(Attachment)
admin.site.register(StorageUsage)

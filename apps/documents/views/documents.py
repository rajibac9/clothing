"""
    GET/POST         /api/v1/documents/           ?document_type= ?status= ?entity_type= ?entity_id= ?search= ?date_from= ?date_to=
    GET/PATCH/DELETE /api/v1/documents/{id}/
    GET              /api/v1/documents/{id}/download/     ?inline=true (images only)
    POST             /api/v1/documents/{id}/finalize/
    POST             /api/v1/documents/{id}/cancel/
    POST             /api/v1/documents/{id}/archive/

RBAC (spec section 14) — never automatic for every employee (see
`docs/documents/DOCUMENT_PERMISSIONS.md`). Tenant isolation: `get_queryset`
scopes to `request.tenant` always; `get_object` (DRF's own default,
`public_id` lookup) 404s a well-formed id from another tenant —
Development Rule 12.
"""

from django.http import FileResponse
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext
from common.exceptions.exceptions import ApplicationError
from common.mixins import SuccessEnvelopeMixin

from .. import services
from ..choices import DocumentType
from ..constants import DOCUMENT_MIME_TYPES, MAX_DOCUMENT_FILE_SIZE
from ..filters import apply_document_filters
from ..models import Document
from ..serializers import DocumentSerializer, DocumentUpdateSerializer


class DocumentViewSet(TenantScopedQuerySetMixin, SuccessEnvelopeMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    queryset = Document.objects.select_related("file", "created_by", "updated_by")
    serializer_class = DocumentSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_serializer_class(self):
        if self.action == "partial_update":
            return DocumentUpdateSerializer
        return DocumentSerializer

    def get_permissions(self):
        code = {
            "create": "documents.document.upload",
            "partial_update": "documents.document.update",
            "destroy": "documents.document.delete",
            "download": "documents.document.download",
            "finalize": "documents.document.manage",
            "cancel": "documents.document.update",
            "archive": "documents.document.update",
        }.get(self.action, "documents.document.view")
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        return apply_document_filters(queryset, self.request.query_params)

    def finalize_response(self, request, response, *args, **kwargs):
        # `download` returns a raw `FileResponse`, not DRF's own
        # `Response` — `SuccessEnvelopeMixin` (an earlier phase's own
        # file) unconditionally reads `response.data`, which a
        # `FileResponse` doesn't have. Same fix Phase 21's own
        # `CSVExportMixin` already applied for the identical reason —
        # bypass the envelope for this one response type, never modify
        # the shared mixin itself.
        if isinstance(response, FileResponse):
            return response
        return super().finalize_response(request, response, *args, **kwargs)

    def create(self, request, *args, **kwargs):
        uploaded_file = request.data.get("file")
        document_type = request.data.get("document_type")
        title = request.data.get("title", "")
        if uploaded_file is None:
            raise ValidationError({"file": "This field is required."})
        if not document_type or document_type not in DocumentType.values:
            raise ValidationError({"document_type": "A valid document_type is required."})

        file_obj = services.upload_file(
            tenant=request.tenant, uploaded_by=request.user, uploaded_file=uploaded_file,
            allowed_mime_types=DOCUMENT_MIME_TYPES, max_size=MAX_DOCUMENT_FILE_SIZE,
        )
        document = services.create_document(
            tenant=request.tenant, document_type=document_type, title=title or uploaded_file.name,
            file_obj=file_obj, created_by=request.user, description=request.data.get("description", ""),
            entity_type=request.data.get("entity_type", ""), entity_id=request.data.get("entity_id", ""),
        )
        return Response(DocumentSerializer(document).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        document = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        for field, value in serializer.validated_data.items():
            setattr(document, field, value)
        document.updated_by = request.user
        document.save(update_fields=[*serializer.validated_data.keys(), "updated_by", "updated_at"])
        return Response(DocumentSerializer(document).data)

    def destroy(self, request, *args, **kwargs):
        document = self.get_object()
        try:
            services.delete_document(document=document)
        except ApplicationError as exc:
            raise ValidationError(str(exc))
        return Response(status=204)

    @action(detail=True, methods=["get"])
    def download(self, request, public_id=None):
        document = self.get_object()
        if document.file is None:
            raise ValidationError("This document has no file.")
        return _stream_file(document.file, inline=request.query_params.get("inline") == "true")

    @action(detail=True, methods=["post"])
    def finalize(self, request, public_id=None):
        document = services.finalize_document(document=self.get_object(), actor=request.user)
        return Response(DocumentSerializer(document).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, public_id=None):
        document = services.cancel_document(document=self.get_object(), actor=request.user)
        return Response(DocumentSerializer(document).data)

    @action(detail=True, methods=["post"])
    def archive(self, request, public_id=None):
        document = services.archive_document(document=self.get_object(), actor=request.user)
        return Response(DocumentSerializer(document).data)


def _stream_file(file_obj, *, inline=False):
    """spec sections 30, 69 — secure download headers. `inline` rendering
    is only ever honored for an actual image (never a PDF/CSV/DOCX,
    where inline rendering by a browser is how a stored-XSS-shaped file
    could otherwise be made to execute in the viewer's own origin)."""
    from ..storage import get_storage_backend

    backend = get_storage_backend(file_obj.visibility)
    handle = backend.open(key=file_obj.storage_key)
    response = FileResponse(handle, content_type=file_obj.mime_type)
    disposition = "inline" if (inline and file_obj.is_image) else "attachment"
    response["Content-Disposition"] = f'{disposition}; filename="{file_obj.original_filename}"'
    response["X-Content-Type-Options"] = "nosniff"
    return response

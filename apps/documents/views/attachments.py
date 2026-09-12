"""
    GET/POST   /api/v1/attachments/?entity_type=SUPPLIER&entity_id=<public_id>
    DELETE     /api/v1/attachments/{id}/?entity_type=SUPPLIER&entity_id=<public_id>

Generic attachment API for entities with no attachment mechanism of
their own (spec sections 9-10, 55) — see `registry.py`'s own module
docstring for the full security reasoning and the exact allowlist.
`entity_type`/`entity_id` are REQUIRED on every call (including DELETE)
specifically so the owning object is re-resolved, tenant-checked, and
permission-checked EVERY time — an `Attachment`'s own internal pk is
never, by itself, enough to authorize anything (spec section 10's own
explicit warning; Development Rule 12).

Two permissions, both required, exactly mirroring Phase 21's own
"separate .export permission on top of .view" precedent: the entity's
OWN permission (can you see/manage THIS supplier/customer/... at all)
AND this app's `documents.document.*` (are you allowed to handle files
at all). Neither alone is sufficient.
"""

from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.engine import has_permission
from apps.tenants.permissions import HasTenantContext
from common.exceptions.exceptions import ApplicationError
from common.mixins import SuccessEnvelopeMixin

from .. import services
from ..models import Attachment
from ..registry import get_attachable_entry
from ..serializers import AttachmentSerializer


def _require_entity_params(request):
    entity_type = request.query_params.get("entity_type") or request.data.get("entity_type")
    entity_id = request.query_params.get("entity_id") or request.data.get("entity_id")
    if not entity_type or not entity_id:
        raise ValidationError({"entity_type": "Required.", "entity_id": "Required."})
    return entity_type, entity_id


def _check_entity_permission(request, entity_type):
    entry = get_attachable_entry(entity_type)
    if entry is None:
        raise ValidationError({"entity_type": f"'{entity_type}' does not support attachments."})
    if not has_permission(request.user, request.tenant, entry["permission_code"]):
        raise PermissionDenied("You do not have access to this record.")


class AttachmentListCreateView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        entity_type, entity_id = _require_entity_params(request)
        _check_entity_permission(request, entity_type)
        try:
            attachments = services.list_attachments(tenant=request.tenant, entity_type=entity_type, entity_id=entity_id)
        except ApplicationError as exc:
            raise ValidationError(str(exc))
        return Response(AttachmentSerializer(attachments, many=True).data)

    def post(self, request):
        entity_type, entity_id = _require_entity_params(request)
        _check_entity_permission(request, entity_type)
        if not has_permission(request.user, request.tenant, "documents.document.upload"):
            raise PermissionDenied("You do not have permission to upload documents.")
        uploaded_file = request.data.get("file")
        if uploaded_file is None:
            raise ValidationError({"file": "This field is required."})
        try:
            attachment = services.attach_file(
                tenant=request.tenant, entity_type=entity_type, entity_id=entity_id,
                uploaded_by=request.user, uploaded_file=uploaded_file, label=request.data.get("label", ""),
            )
        except ApplicationError as exc:
            raise ValidationError(str(exc))
        return Response(AttachmentSerializer(attachment).data, status=201)


class AttachmentDetailView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext]

    def delete(self, request, attachment_id):
        entity_type, entity_id = _require_entity_params(request)
        _check_entity_permission(request, entity_type)
        if not has_permission(request.user, request.tenant, "documents.document.delete"):
            raise PermissionDenied("You do not have permission to delete documents.")
        try:
            obj, entry = services.resolve_attachable_object(tenant=request.tenant, entity_type=entity_type, entity_id=entity_id)
        except ApplicationError as exc:
            raise ValidationError(str(exc))
        from django.contrib.contenttypes.models import ContentType
        from django.shortcuts import get_object_or_404

        content_type = ContentType.objects.get_for_model(entry["model"])
        attachment = get_object_or_404(Attachment, pk=attachment_id, content_type=content_type, object_id=obj.pk)
        services.remove_attachment(attachment=attachment)
        return Response(status=204)

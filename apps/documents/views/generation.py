"""
    POST /api/v1/documents/generate/    {"document_type": "sales_invoice", "entity_type": "SALES_ORDER", "entity_id": "<public_id>"}

Document generation (spec sections 35-42). Resolves the SOURCE record
through its own tenant-scoped lookup (never trusting the id alone —
Development Rule 12) and delegates entirely to `services.generate_*_document`,
which never recomputes a total/tax/discount itself (Development Rule 67's
continuation from Phase 21) — see `document_generators.py`'s own module
docstring.
"""

from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext
from common.exceptions.exceptions import ApplicationError
from common.mixins import SuccessEnvelopeMixin

from .. import services
from ..serializers import DocumentSerializer


def _resolve_sales_order(tenant, entity_id):
    from apps.sales.models import SalesOrder

    return SalesOrder.objects.get(tenant=tenant, public_id=entity_id)


def _resolve_purchase_order(tenant, entity_id):
    from apps.purchasing.models import PurchaseOrder

    return PurchaseOrder.objects.get(tenant=tenant, public_id=entity_id)


def _resolve_sales_return(tenant, entity_id):
    from apps.returns.models import SalesReturn

    return SalesReturn.objects.get(tenant=tenant, public_id=entity_id)


_GENERATORS = {
    "sales_invoice": (_resolve_sales_order, lambda obj, actor: services.generate_invoice_document(sales_order=obj, actor=actor)),
    "sales_receipt": (_resolve_sales_order, lambda obj, actor: services.generate_receipt_document(sales_order=obj, actor=actor)),
    "purchase_order": (_resolve_purchase_order, lambda obj, actor: services.generate_purchase_order_document(purchase_order=obj, actor=actor)),
    "sales_credit_note": (_resolve_sales_return, lambda obj, actor: services.generate_credit_note_document(sales_return=obj, actor=actor)),
}


class GenerateDocumentView(SuccessEnvelopeMixin, APIView):
    def get_permissions(self):
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission("documents.document.generate")()]

    def post(self, request):
        document_type = request.data.get("document_type")
        entity_id = request.data.get("entity_id")
        entry = _GENERATORS.get(document_type)
        if entry is None or not entity_id:
            raise ValidationError({"document_type": f"Must be one of {sorted(_GENERATORS.keys())}.", "entity_id": "Required."})

        resolver, generator = entry
        from django.core.exceptions import ObjectDoesNotExist
        from rest_framework.exceptions import NotFound

        try:
            source_object = resolver(request.tenant, entity_id)
        except ObjectDoesNotExist:
            raise NotFound("The requested record was not found.")  # Development Rule 12

        try:
            document = generator(source_object, request.user)
        except ApplicationError as exc:
            raise ValidationError(str(exc))
        return Response(DocumentSerializer(document).data, status=201)

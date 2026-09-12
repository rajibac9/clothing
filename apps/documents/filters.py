"""Allowlisted query-param filtering (spec sections 58-60) — never an
arbitrary client-supplied ORM lookup, mirroring apps.notifications.filters
from Phase 22."""


def apply_document_filters(queryset, params):
    document_type = params.get("document_type")
    if document_type:
        queryset = queryset.filter(document_type=document_type)

    status = params.get("status")
    if status:
        queryset = queryset.filter(status=status)

    entity_type = params.get("entity_type")
    if entity_type:
        queryset = queryset.filter(entity_type=entity_type)

    entity_id = params.get("entity_id")
    if entity_id:
        queryset = queryset.filter(entity_id=entity_id)

    uploaded_by = params.get("uploaded_by")
    if uploaded_by:
        queryset = queryset.filter(created_by__public_id=uploaded_by)

    search = params.get("search")
    if search:
        queryset = queryset.filter(title__icontains=search)

    date_from = params.get("date_from")
    if date_from:
        queryset = queryset.filter(created_at__date__gte=date_from)
    date_to = params.get("date_to")
    if date_to:
        queryset = queryset.filter(created_at__date__lte=date_to)

    return queryset

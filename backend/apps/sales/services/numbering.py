"""
Sales order/fulfillment numbering — reuses Phase 10's `DocumentSequence`/
`next_document_number()` (`apps.purchasing.services.numbering`) rather
than building a third copy of the same counter (Customer, Phase 11,
already did this once — see that app's own services/customers.py
docstring for the full reasoning: `document_type` is a free string kept
generic specifically for this kind of reuse, and a later phase
depending on an earlier phase's service follows this project's existing
dependency direction throughout).
"""

from apps.purchasing.services.numbering import next_document_number


def next_sales_order_number(*, tenant):
    return next_document_number(tenant=tenant, document_type="sales_order", prefix="SO")


def next_sales_fulfillment_number(*, tenant):
    return next_document_number(tenant=tenant, document_type="sales_fulfillment", prefix="FUL")

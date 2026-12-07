from apps.purchasing.services.numbering import next_document_number


def next_return_number(*, tenant):
    return next_document_number(tenant=tenant, document_type="sales_return", prefix="RET")

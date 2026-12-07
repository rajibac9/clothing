from apps.purchasing.services.numbering import next_document_number


def next_loyalty_account_number(*, tenant):
    return next_document_number(tenant=tenant, document_type="loyalty_account", prefix="LOY")

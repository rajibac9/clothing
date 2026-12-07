from apps.purchasing.services.numbering import next_document_number


def next_journal_number(*, tenant):
    return next_document_number(tenant=tenant, document_type="journal_entry", prefix="JE")

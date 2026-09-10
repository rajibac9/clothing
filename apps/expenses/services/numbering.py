from apps.purchasing.services.numbering import next_document_number


def next_expense_number(*, tenant):
    return next_document_number(tenant=tenant, document_type="expense", prefix="EXP")

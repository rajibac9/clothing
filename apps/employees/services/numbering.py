from apps.purchasing.services.numbering import next_document_number


def next_employee_number(*, tenant):
    return next_document_number(tenant=tenant, document_type="employee", prefix="EMP")

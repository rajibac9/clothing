"""
Customer service layer (Phase 11 spec sections 4-7, 49).

CUSTOMER NUMBERING — reuses Phase 10's `DocumentSequence`/
`next_document_number()` (`apps.purchasing.services.numbering`) rather
than duplicating a second concurrency-safe counter. That table was
deliberately built generic (`document_type` is a free string — see its
own docstring: "a future phase needing its own sequence can reuse it
directly") specifically for this moment. Importing a Phase 10 service
from this Phase 11 app follows the SAME dependency direction every
other cross-app call in this project already uses — a later phase
depending on an earlier phase's service (`apps.purchasing` itself
already depends on `apps.suppliers`, `apps.inventory`, `apps.products`,
`apps.warehouses` this same way) — never a new or backward direction.
`customer_number` has no client-override path at all (spec section 6 is
stricter than Supplier's own `code`, which does allow one): it is
always server-generated, full stop.

STATUS TRANSITIONS — see CustomerStatus's own docstring for why
ARCHIVED is reachable back to ACTIVE here, unlike every prior phase's
terminal-archive convention.
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from apps.purchasing.services.numbering import next_document_number

from ..models import Customer, CustomerStatus
from ..validators import validate_customer_name

logger = logging.getLogger("erpfornepal.customers")

VALID_STATUS_TRANSITIONS = {
    CustomerStatus.ACTIVE: {CustomerStatus.INACTIVE, CustomerStatus.SUSPENDED, CustomerStatus.ARCHIVED},
    CustomerStatus.INACTIVE: {CustomerStatus.ACTIVE},
    CustomerStatus.SUSPENDED: {CustomerStatus.ACTIVE},
    CustomerStatus.ARCHIVED: {CustomerStatus.ACTIVE},
}


def _validate_customer_group(tenant, customer_group):
    if customer_group is None:
        return
    if customer_group.tenant_id != tenant.id:
        raise ApplicationError("This customer group does not belong to the current tenant.")
    if not customer_group.is_active:
        raise ApplicationError("Cannot assign an inactive customer group to a customer.")


@transaction.atomic
def create_customer(*, tenant, customer_type, customer_group=None, first_name="", last_name="", company_name="", **fields):
    validate_customer_name(customer_type=customer_type, first_name=first_name, last_name=last_name, company_name=company_name)
    _validate_customer_group(tenant, customer_group)

    customer_number = next_document_number(tenant=tenant, document_type="customer", prefix="CUS")
    customer = Customer(
        tenant=tenant,
        customer_number=customer_number,
        customer_type=customer_type,
        customer_group=customer_group,
        first_name=first_name,
        last_name=last_name,
        company_name=company_name,
        **fields,
    )
    customer.full_clean(exclude=["tenant", "customer_number"])
    customer.save()
    logger.info("customers.customer_created", extra={"customer_id": customer.pk, "tenant_id": tenant.pk})
    return customer


@transaction.atomic
def update_customer(*, customer, customer_group=..., **fields):
    if customer_group is not ...:
        _validate_customer_group(customer.tenant, customer_group)
        customer.customer_group = customer_group

    customer_type = fields.get("customer_type", customer.customer_type)
    first_name = fields.get("first_name", customer.first_name)
    last_name = fields.get("last_name", customer.last_name)
    company_name = fields.get("company_name", customer.company_name)
    validate_customer_name(customer_type=customer_type, first_name=first_name, last_name=last_name, company_name=company_name)

    for field, value in fields.items():
        setattr(customer, field, value)

    customer.full_clean(exclude=["tenant", "customer_number"])
    customer.save()
    logger.info("customers.customer_updated", extra={"customer_id": customer.pk})
    return customer


@transaction.atomic
def transition_status(*, customer, new_status):
    allowed = VALID_STATUS_TRANSITIONS.get(customer.status, set())
    if new_status not in allowed:
        raise ApplicationError(f"Cannot move a customer from '{customer.status}' to '{new_status}'.")
    customer.status = new_status
    customer.save(update_fields=["status", "updated_at"])
    # Sensitive-audit rule (spec section 44): log that the status
    # changed, not the customer's own PII — nothing here does.
    logger.info("customers.customer_status_changed", extra={"customer_id": customer.pk, "status": new_status})
    return customer


def activate_customer(*, customer):
    return transition_status(customer=customer, new_status=CustomerStatus.ACTIVE)


def deactivate_customer(*, customer):
    return transition_status(customer=customer, new_status=CustomerStatus.INACTIVE)


def suspend_customer(*, customer):
    return transition_status(customer=customer, new_status=CustomerStatus.SUSPENDED)


def archive_customer(*, customer):
    return transition_status(customer=customer, new_status=CustomerStatus.ARCHIVED)

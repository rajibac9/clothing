import logging

from django.db import transaction
from django.utils.text import slugify

from common.exceptions.exceptions import ApplicationError

from ..models import AttributeDefinition

logger = logging.getLogger("erpfornepal.products")


def _resolve_attribute_code(tenant, name, preferred_code=None):
    """See apps.products.services.category._resolve_category_slug for
    the full reasoning behind this pattern."""
    if preferred_code:
        candidate = slugify(preferred_code)
        if AttributeDefinition.objects.filter(tenant=tenant, code__iexact=candidate).exists():
            raise ApplicationError(f"An attribute with code '{candidate}' already exists in this tenant.")
        return candidate

    base = slugify(name)
    candidate = base
    suffix = 2
    while AttributeDefinition.objects.filter(tenant=tenant, code__iexact=candidate).exists():
        candidate = f"{base}-{suffix}"
        suffix += 1
    return candidate


class AttributeService:
    @staticmethod
    @transaction.atomic
    def create_attribute(*, tenant, name, code=None, **fields):
        attribute = AttributeDefinition(
            tenant=tenant, name=name, code=_resolve_attribute_code(tenant, name, code), **fields
        )
        attribute.full_clean(exclude=["tenant"])
        attribute.save()
        logger.info("products.attribute_created", extra={"attribute_id": attribute.pk, "tenant_id": tenant.pk})
        return attribute

    @staticmethod
    @transaction.atomic
    def update_attribute(*, attribute, **fields):
        for field, value in fields.items():
            setattr(attribute, field, value)
        attribute.full_clean(exclude=["tenant"])
        attribute.save()
        logger.info("products.attribute_updated", extra={"attribute_id": attribute.pk})
        return attribute

    @staticmethod
    @transaction.atomic
    def deactivate_attribute(*, attribute):
        attribute.is_active = False
        attribute.save(update_fields=["is_active", "updated_at"])
        logger.info("products.attribute_deactivated", extra={"attribute_id": attribute.pk})
        return attribute

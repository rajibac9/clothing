import logging

from django.db import transaction
from django.utils.text import slugify

from common.exceptions.exceptions import ApplicationError

from ..models import AttributeDataType, AttributeOption

logger = logging.getLogger("erpfornepal.products")


def _resolve_option_code(attribute, value, preferred_code=None):
    """Same explicit-check pattern as every other code/slug field in
    this app (see apps.products.services.category._resolve_category_slug)."""
    if preferred_code:
        candidate = slugify(preferred_code)
        if AttributeOption.objects.filter(attribute=attribute, code__iexact=candidate).exists():
            raise ApplicationError(f"An option with code '{candidate}' already exists for this attribute.")
        return candidate

    base = slugify(value)
    candidate = base
    suffix = 2
    while AttributeOption.objects.filter(attribute=attribute, code__iexact=candidate).exists():
        candidate = f"{base}-{suffix}"
        suffix += 1
    return candidate


class AttributeOptionService:
    @staticmethod
    @transaction.atomic
    def create_option(*, attribute, value, code=None, **fields):
        if attribute.data_type != AttributeDataType.CHOICE:
            raise ApplicationError("Options can only be added to a CHOICE attribute.")

        option = AttributeOption(
            attribute=attribute, value=value, code=_resolve_option_code(attribute, value, code), **fields
        )
        option.full_clean(exclude=["attribute"])
        option.save()
        current_choices = list(attribute.choices or [])
        if value not in current_choices:
            current_choices.append(value)
            attribute.choices = current_choices
            attribute.save(update_fields=["choices", "updated_at"])
        logger.info("products.attribute_option_created", extra={"option_id": option.pk, "attribute_id": attribute.pk})
        return option

    @staticmethod
    @transaction.atomic
    def update_option(*, option, **fields):
        for field, value in fields.items():
            setattr(option, field, value)
        option.full_clean(exclude=["attribute"])
        option.save()
        logger.info("products.attribute_option_updated", extra={"option_id": option.pk})
        return option

    @staticmethod
    @transaction.atomic
    def deactivate_option(*, option):
        """Existing variants keep their reference — see
        ProductVariantAttributeValue's on_delete=PROTECT and Phase 07
        spec section 71. Only NEW variant assignments are blocked, in
        ProductVariantService."""
        option.is_active = False
        option.save(update_fields=["is_active", "updated_at"])
        logger.info("products.attribute_option_deactivated", extra={"option_id": option.pk})
        return option

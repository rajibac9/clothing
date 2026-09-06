import logging

from django.db import transaction
from django.utils.text import slugify

from common.exceptions.exceptions import ApplicationError

from ..models import Brand

logger = logging.getLogger("erpfornepal.products")


def _resolve_brand_slug(tenant, name, preferred_slug=None):
    """See apps.products.services.category._resolve_category_slug for
    the full reasoning — same rule, same reason for the explicit check."""
    if preferred_slug:
        candidate = slugify(preferred_slug)
        if Brand.objects.filter(tenant=tenant, slug__iexact=candidate).exists():
            raise ApplicationError(f"A brand with slug '{candidate}' already exists in this tenant.")
        return candidate

    base = slugify(name)
    candidate = base
    suffix = 2
    while Brand.objects.filter(tenant=tenant, slug__iexact=candidate).exists():
        candidate = f"{base}-{suffix}"
        suffix += 1
    return candidate


class BrandService:
    @staticmethod
    @transaction.atomic
    def create_brand(*, tenant, name, slug=None, **fields):
        brand = Brand(tenant=tenant, name=name, slug=_resolve_brand_slug(tenant, name, slug), **fields)
        brand.full_clean(exclude=["tenant"])
        brand.save()
        logger.info("products.brand_created", extra={"brand_id": brand.pk, "tenant_id": tenant.pk})
        return brand

    @staticmethod
    @transaction.atomic
    def update_brand(*, brand, **fields):
        for field, value in fields.items():
            setattr(brand, field, value)
        brand.full_clean(exclude=["tenant"])
        brand.save()
        logger.info("products.brand_updated", extra={"brand_id": brand.pk})
        return brand

    @staticmethod
    @transaction.atomic
    def deactivate_brand(*, brand):
        brand.is_active = False
        brand.save(update_fields=["is_active", "updated_at"])
        logger.info("products.brand_deactivated", extra={"brand_id": brand.pk})
        return brand

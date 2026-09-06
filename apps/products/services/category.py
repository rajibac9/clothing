import logging

from django.db import transaction
from django.utils.text import slugify

from common.exceptions.exceptions import ApplicationError

from ..models import Category

logger = logging.getLogger("erpfornepal.products")


def _resolve_category_slug(tenant, name, preferred_slug=None):
    """
    Same rule as apps.branches.services._resolve_branch_code (Phase 05):
    an explicitly-supplied slug is validated and never silently altered
    — a collision is a 400, not a quietly-renamed slug the caller didn't
    ask for. Only an auto-derived slug (none supplied) gets a numeric
    suffix to guarantee uniqueness, since that slug is ours to invent.

    Checked explicitly rather than left to full_clean() alone: Django's
    Python-level unique validation doesn't reliably cover the
    expression-based UniqueConstraint(Lower("slug"), ...) this project
    uses for case-insensitive uniqueness — the DB constraint remains the
    real backstop either way.
    """
    if preferred_slug:
        candidate = slugify(preferred_slug)
        if Category.objects.filter(tenant=tenant, slug__iexact=candidate).exists():
            raise ApplicationError(f"A category with slug '{candidate}' already exists in this tenant.")
        return candidate

    base = slugify(name)
    candidate = base
    suffix = 2
    while Category.objects.filter(tenant=tenant, slug__iexact=candidate).exists():
        candidate = f"{base}-{suffix}"
        suffix += 1
    return candidate


class CategoryService:
    @staticmethod
    @transaction.atomic
    def create_category(*, tenant, name, slug=None, parent=None, **fields):
        if parent is not None and parent.tenant_id != tenant.id:
            raise ApplicationError("Parent category must belong to the same tenant.")

        category = Category(
            tenant=tenant, name=name, slug=_resolve_category_slug(tenant, name, slug), parent=parent, **fields
        )
        category.full_clean(exclude=["tenant"])
        category.save()
        logger.info("products.category_created", extra={"category_id": category.pk, "tenant_id": tenant.pk})
        return category

    @staticmethod
    @transaction.atomic
    def update_category(*, category, parent=..., **fields):
        if parent is not ...:  # sentinel distinguishes "not provided" from "explicitly cleared to None"
            if parent is not None and parent.tenant_id != category.tenant_id:
                raise ApplicationError("Parent category must belong to the same tenant.")
            category.parent = parent
        for field, value in fields.items():
            setattr(category, field, value)
        category.full_clean(exclude=["tenant"])
        category.save()
        logger.info("products.category_updated", extra={"category_id": category.pk})
        return category

    @staticmethod
    @transaction.atomic
    def deactivate_category(*, category):
        """Soft-delete only — existing products keep their category
        reference intact (Phase 06 spec section 18); no cascade."""
        category.is_active = False
        category.save(update_fields=["is_active", "updated_at"])
        logger.info("products.category_deactivated", extra={"category_id": category.pk})
        return category

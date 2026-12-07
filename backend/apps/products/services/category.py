import logging

from django.db import transaction
from django.utils.text import slugify

from common.exceptions.exceptions import ApplicationError

from ..models import Category

logger = logging.getLogger("erpfornepal.products")

FANCY_CLOTHING_CATEGORY_PRESETS = [
    {
        "name": "Women's Wear",
        "slug": "womens-wear",
        "description": "Contemporary & fancy women's apparel",
        "sort_order": 10,
        "children": [
            ("Party & Evening Dresses", "party-dresses", "Gowns, cocktail & evening dresses", 11),
            ("Kurtis & Co-ord Sets", "kurtis-coord-sets", "Designer kurtis, tunics & matching sets", 12),
            ("Tops & Blouses", "tops-blouses", "Fancy tops, shirts & crop tops", 13),
            ("Sarees & Lehengas", "sarees-lehengas", "Festive, bridal & party ethnic wear", 14),
            ("Jeans & Trousers", "womens-bottoms", "Denims, palazzos, skirts & wide-leg pants", 15),
        ],
    },
    {
        "name": "Men's Wear",
        "slug": "mens-wear",
        "description": "Smart-casual, formal & street menswear",
        "sort_order": 20,
        "children": [
            ("Shirts", "mens-shirts", "Formal, casual & linen shirts", 21),
            ("T-Shirts & Polos", "tshirts-polos", "Graphic tees, oversized & polo shirts", 22),
            ("Jackets & Blazers", "jackets-blazers", "Blazers, denim jackets & outerwear", 23),
            ("Jeans & Chinos", "mens-bottoms", "Slim, regular & relaxed fit bottoms", 24),
            ("Men's Ethnic Wear", "mens-ethnic", "Daura Suruwal, kurta sets & waistcoats", 25),
        ],
    },
    {
        "name": "Kids' Wear",
        "slug": "kids-wear",
        "description": "Boys & girls party and everyday clothing",
        "sort_order": 30,
        "children": [],
    },
    {
        "name": "Footwear",
        "slug": "footwear",
        "description": "Heels, sneakers, loafers & festive footwear",
        "sort_order": 40,
        "children": [],
    },
    {
        "name": "Fashion Accessories",
        "slug": "fashion-accessories",
        "description": "Bags, shawls, belts, jewelry & scarves",
        "sort_order": 50,
        "children": [],
    },
]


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

    @staticmethod
    @transaction.atomic
    def seed_clothing_presets(*, tenant):
        """Idempotently seeds standard fancy clothing parent & child categories."""
        seeded = []
        for group in FANCY_CLOTHING_CATEGORY_PRESETS:
            parent = Category.objects.filter(tenant=tenant, slug__iexact=group["slug"]).first()
            if parent is None:
                parent = Category(
                    tenant=tenant,
                    name=group["name"],
                    slug=group["slug"],
                    description=group["description"],
                    sort_order=group["sort_order"],
                    is_active=True,
                )
                parent.full_clean(exclude=["tenant"])
                parent.save()
            elif not parent.is_active:
                parent.is_active = True
                parent.save(update_fields=["is_active", "updated_at"])
            seeded.append(parent)

            for child_name, child_slug, child_desc, child_order in group["children"]:
                child = Category.objects.filter(tenant=tenant, slug__iexact=child_slug).first()
                if child is None:
                    child = Category(
                        tenant=tenant,
                        name=child_name,
                        slug=child_slug,
                        description=child_desc,
                        parent=parent,
                        sort_order=child_order,
                        is_active=True,
                    )
                    child.full_clean(exclude=["tenant"])
                    child.save()
                elif not child.is_active:
                    child.is_active = True
                    child.save(update_fields=["is_active", "updated_at"])
                seeded.append(child)

        logger.info("products.clothing_categories_seeded", extra={"tenant_id": tenant.pk, "count": len(seeded)})
        return seeded

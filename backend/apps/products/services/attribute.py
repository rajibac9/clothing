import logging

from django.db import transaction
from django.utils.text import slugify

from common.exceptions.exceptions import ApplicationError

from ..models import AttributeDataType, AttributeDefinition, AttributeOption

logger = logging.getLogger("erpfornepal.products")

RETAIL_ATTRIBUTE_PRESETS = [
    {
        "name": "Size",
        "code": "size",
        "options": [
            ("XS", "xs"),
            ("S", "s"),
            ("M", "m"),
            ("L", "l"),
            ("XL", "xl"),
            ("XXL", "xxl"),
            ("3XL", "3xl"),
            ("Free Size", "free-size"),
            ("28", "28"),
            ("30", "30"),
            ("32", "32"),
            ("34", "34"),
            ("36", "36"),
            ("38", "38"),
            ("40", "40"),
            ("42", "42"),
        ],
    },
    {
        "name": "Color",
        "code": "color",
        "options": [
            ("Black", "black"),
            ("White", "white"),
            ("Red", "red"),
            ("Blue", "blue"),
            ("Navy", "navy"),
            ("Green", "green"),
            ("Olive", "olive"),
            ("Yellow", "yellow"),
            ("Pink", "pink"),
            ("Maroon", "maroon"),
            ("Purple", "purple"),
            ("Grey", "grey"),
            ("Beige", "beige"),
            ("Brown", "brown"),
            ("Cream", "cream"),
            ("Orange", "orange"),
            ("Multi", "multi"),
        ],
    },
]

CLOTHING_SPEC_PRESETS = [
    {
        "name": "Fabric",
        "code": "fabric",
        "choices": [
            "Cotton",
            "Silk",
            "Chiffon",
            "Georgette",
            "Linen",
            "Denim",
            "Velvet",
            "Satin",
            "Wool / Cashmere",
            "Rayon",
            "Organza",
            "Polyester Blend",
        ],
    },
    {
        "name": "Fit",
        "code": "fit",
        "choices": [
            "Slim Fit",
            "Regular Fit",
            "Relaxed / Oversized",
            "Tailored Fit",
            "A-Line",
            "Bodycon",
            "Free Flow",
        ],
    },
    {
        "name": "Season",
        "code": "season",
        "choices": [
            "All Season",
            "Summer",
            "Winter",
            "Festive / Dashain-Tihar",
            "Monsoon",
            "Spring / Autumn",
        ],
    },
    {
        "name": "Collection / Gender",
        "code": "gender",
        "choices": [
            "Women",
            "Men",
            "Unisex",
            "Kids - Girls",
            "Kids - Boys",
        ],
    },
    {
        "name": "Occasion",
        "code": "occasion",
        "choices": [
            "Party & Evening",
            "Casual",
            "Formal / Office",
            "Festive & Wedding",
            "Streetwear",
        ],
    },
]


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

    @staticmethod
    @transaction.atomic
    def seed_retail_presets(*, tenant):
        """
        Idempotently ensures standard clothing & fancy retail variant
        attributes (Size, Color) and their AttributeOption rows exist for
        the tenant. Safe to call repeatedly without duplicating rows or
        overwriting user customizations.
        """
        seeded = []
        for preset in RETAIL_ATTRIBUTE_PRESETS:
            option_labels = [label for label, _ in preset["options"]]
            attribute = AttributeDefinition.objects.filter(
                tenant=tenant, code__iexact=preset["code"]
            ).first()
            if attribute is None:
                attribute = AttributeDefinition(
                    tenant=tenant,
                    name=preset["name"],
                    code=preset["code"],
                    data_type=AttributeDataType.CHOICE,
                    choices=option_labels,
                    is_filterable=True,
                    is_variant_attribute=True,
                    is_active=True,
                )
                attribute.full_clean(exclude=["tenant"])
                attribute.save()
            else:
                changed = False
                if not attribute.is_variant_attribute and attribute.data_type == AttributeDataType.CHOICE:
                    attribute.is_variant_attribute = True
                    changed = True
                if not attribute.is_active:
                    attribute.is_active = True
                    changed = True
                existing_choices = list(attribute.choices or [])
                for label in option_labels:
                    if label not in existing_choices:
                        existing_choices.append(label)
                        changed = True
                if changed:
                    attribute.choices = existing_choices
                    attribute.save(update_fields=["is_variant_attribute", "is_active", "choices", "updated_at"])

            for idx, (label, code) in enumerate(preset["options"]):
                opt = AttributeOption.objects.filter(attribute=attribute, code__iexact=code).first()
                if opt is None:
                    opt = AttributeOption.objects.filter(attribute=attribute, value__iexact=label).first()
                if opt is None:
                    opt = AttributeOption(
                        attribute=attribute,
                        value=label,
                        code=code,
                        sort_order=(idx + 1) * 10,
                        is_active=True,
                    )
                    opt.full_clean(exclude=["attribute"])
                    opt.save()
                elif not opt.is_active:
                    opt.is_active = True
                    opt.save(update_fields=["is_active", "updated_at"])

            seeded.append(attribute)

        logger.info("products.retail_presets_seeded", extra={"tenant_id": tenant.pk})
        return seeded

    @staticmethod
    @transaction.atomic
    def seed_clothing_specs(*, tenant):
        """
        Idempotently seeds non-variant clothing specification attributes
        (Fabric, Fit, Season, Collection/Gender, Occasion) for fancy clothing stores.
        """
        seeded = []
        for preset in CLOTHING_SPEC_PRESETS:
            attribute = AttributeDefinition.objects.filter(
                tenant=tenant, code__iexact=preset["code"]
            ).first()
            if attribute is None:
                attribute = AttributeDefinition(
                    tenant=tenant,
                    name=preset["name"],
                    code=preset["code"],
                    data_type=AttributeDataType.CHOICE,
                    choices=list(preset["choices"]),
                    is_filterable=True,
                    is_variant_attribute=False,
                    is_active=True,
                )
                attribute.full_clean(exclude=["tenant"])
                attribute.save()
            else:
                changed = False
                if not attribute.is_active:
                    attribute.is_active = True
                    changed = True
                existing_choices = list(attribute.choices or [])
                for choice in preset["choices"]:
                    if choice not in existing_choices:
                        existing_choices.append(choice)
                        changed = True
                if changed:
                    attribute.choices = existing_choices
                    attribute.save(update_fields=["is_active", "choices", "updated_at"])

            for idx, label in enumerate(preset["choices"]):
                code = slugify(label)
                opt = AttributeOption.objects.filter(attribute=attribute, code__iexact=code).first()
                if opt is None:
                    opt = AttributeOption(
                        attribute=attribute,
                        value=label,
                        code=code,
                        sort_order=(idx + 1) * 10,
                        is_active=True,
                    )
                    opt.full_clean(exclude=["attribute"])
                    opt.save()
                elif not opt.is_active:
                    opt.is_active = True
                    opt.save(update_fields=["is_active", "updated_at"])

            seeded.append(attribute)

        logger.info("products.clothing_specs_seeded", extra={"tenant_id": tenant.pk})
        return seeded

"""
ProductVariant service layer.

REQUIRED-ATTRIBUTE-SET DECISION (Phase 07 spec sections 22, 43): the
spec describes a product "declaring which attributes are relevant" and
then requiring every variant to supply them. Rather than add a new
Product<->AttributeDefinition relevance/requirement model, this
implementation derives the rule from the product's own variants: THE
FIRST variant created for a product establishes its attribute
dimensions (e.g. Color+Size); every subsequent variant of that product
must use exactly that same set of attributes (different option values
are fine — different attributes are not). This gets the same practical
guarantee ("Black/M is valid, Black-only is not, once Color+Size is the
product's pattern") without a new table, and matches how virtually
every real retail/e-commerce system actually behaves — a product's
variant axes don't change variant-by-variant. Documented here and in
the Phase 07 report as a deliberate scope simplification.
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import AttributeDataType, ProductStatus, ProductVariant, ProductVariantAttributeValue, ProductVariantImage
from .identifiers import check_barcode_unique_for_tenant, check_sku_unique_for_tenant
from .product import VALID_STATUS_TRANSITIONS

logger = logging.getLogger("erpfornepal.products")


def compute_combination_signature(attribute_option_codes):
    """
    `attribute_option_codes`: iterable of (attribute_code, option_code)
    strings. Normalizes case and attribute order so "Color=Black,
    Size=M" and "Size=M, Color=Black" produce the identical signature
    (Phase 07 spec sections 26, 58-59) — an empty iterable yields "",
    the signature of a product's one attribute-less default variant
    (spec section 27).
    """
    normalized = sorted((a.lower(), o.lower()) for a, o in attribute_option_codes)
    return "|".join(f"{a}:{o}" for a, o in normalized)


def validate_variant_attributes(*, product, attribute_option_pairs, exclude_variant_pk=None):
    """
    `attribute_option_pairs`: list of (AttributeDefinition, AttributeOption)
    instances. Returns the combination_signature for this set. Raises
    ApplicationError on any violation — cross-tenant attribute/option,
    wrong data type, not marked variant-usable, inactive option,
    duplicate attribute on this variant, inconsistent attribute set
    versus the product's other variants, or a duplicate combination.
    """
    seen_attribute_ids = set()
    codes = []
    for attribute, option in attribute_option_pairs:
        if attribute.tenant_id != product.tenant_id:
            raise ApplicationError("This attribute does not belong to the current tenant.")
        if not attribute.is_variant_attribute:
            raise ApplicationError(f"'{attribute.name}' is not marked as usable for variants.")
        if attribute.data_type != AttributeDataType.CHOICE:
            raise ApplicationError(f"'{attribute.name}' must be a CHOICE attribute to define variants.")
        if option.attribute_id != attribute.id:
            raise ApplicationError(f"This option does not belong to the '{attribute.name}' attribute.")
        if not option.is_active:
            raise ApplicationError(f"'{option.value}' is not an active option for '{attribute.name}'.")
        if attribute.id in seen_attribute_ids:
            raise ApplicationError(f"Duplicate attribute '{attribute.name}' on the same variant.")
        seen_attribute_ids.add(attribute.id)
        codes.append((attribute.code, option.code))

    # Consistent dimension set across the product's variants — see
    # module docstring for why this is the "required attributes" rule.
    # Skipped entirely for a from-scratch attribute-less default variant
    # (spec section 27): there's nothing to be consistent WITH yet, and
    # an empty set trivially "matches" only another empty set anyway.
    if attribute_option_pairs:
        existing = product.variants.exclude(pk=exclude_variant_pk).prefetch_related("attribute_values").first()
        if existing is not None:
            expected_ids = set(existing.attribute_values.values_list("attribute_id", flat=True))
            if expected_ids and seen_attribute_ids != expected_ids:
                raise ApplicationError(
                    "This variant must use the same set of attributes as the product's other variants."
                )

    # Always checked, even for the empty-attributes case — a product can
    # have at most one attribute-less "default" variant (its signature
    # is "", same as any other signature value for this purpose).
    signature = compute_combination_signature(codes)
    conflict = product.variants.filter(combination_signature=signature).exclude(pk=exclude_variant_pk)
    if conflict.exists():
        raise ApplicationError("A variant with this exact attribute combination already exists for this product.")

    return signature


class ProductVariantService:
    @staticmethod
    @transaction.atomic
    def create_variant(*, product, sku, attribute_pairs=None, **fields):
        attribute_pairs = attribute_pairs or []
        tenant = product.tenant

        check_sku_unique_for_tenant(tenant, sku)
        check_barcode_unique_for_tenant(tenant, fields.get("barcode"))
        signature = validate_variant_attributes(product=product, attribute_option_pairs=attribute_pairs)

        variant = ProductVariant(product=product, sku=sku, combination_signature=signature, **fields)
        variant.full_clean(exclude=["product", "combination_signature"])
        variant.save()

        for attribute, option in attribute_pairs:
            ProductVariantAttributeValue.objects.create(variant=variant, attribute=attribute, option=option)

        logger.info("products.variant_created", extra={"variant_id": variant.pk, "product_id": product.pk})
        return variant

    @staticmethod
    @transaction.atomic
    def update_variant(*, variant, sku=..., attribute_pairs=None, **fields):
        tenant = variant.product.tenant

        if sku is not ...:
            check_sku_unique_for_tenant(tenant, sku, exclude_variant_pk=variant.pk)
            variant.sku = sku
        if "barcode" in fields:
            check_barcode_unique_for_tenant(tenant, fields["barcode"], exclude_variant_pk=variant.pk)

        if attribute_pairs is not None:
            variant.combination_signature = validate_variant_attributes(
                product=variant.product, attribute_option_pairs=attribute_pairs, exclude_variant_pk=variant.pk
            )

        for field, value in fields.items():
            setattr(variant, field, value)

        variant.full_clean(exclude=["product", "combination_signature"])
        variant.save()

        if attribute_pairs is not None:
            variant.attribute_values.all().delete()
            for attribute, option in attribute_pairs:
                ProductVariantAttributeValue.objects.create(variant=variant, attribute=attribute, option=option)

        logger.info("products.variant_updated", extra={"variant_id": variant.pk})
        return variant

    @staticmethod
    @transaction.atomic
    def transition_status(*, variant, new_status):
        allowed = VALID_STATUS_TRANSITIONS.get(variant.status, set())
        if new_status not in allowed:
            raise ApplicationError(f"Cannot move a variant from '{variant.status}' to '{new_status}'.")
        variant.status = new_status
        variant.save(update_fields=["status", "updated_at"])
        logger.info("products.variant_status_changed", extra={"variant_id": variant.pk, "status": new_status})
        return variant

    @staticmethod
    def activate_variant(*, variant):
        return ProductVariantService.transition_status(variant=variant, new_status=ProductStatus.ACTIVE)

    @staticmethod
    def deactivate_variant(*, variant):
        return ProductVariantService.transition_status(variant=variant, new_status=ProductStatus.INACTIVE)

    @staticmethod
    def archive_variant(*, variant):
        return ProductVariantService.transition_status(variant=variant, new_status=ProductStatus.ARCHIVED)

    # -- Images (mirrors ProductService's image methods exactly) ------------

    @staticmethod
    @transaction.atomic
    def add_image(*, variant, image_url, alt_text="", sort_order=0, make_primary=False):
        is_first_image = not variant.images.exists()
        image = ProductVariantImage(variant=variant, image_url=image_url, alt_text=alt_text, sort_order=sort_order)
        image.full_clean()
        image.save()
        if make_primary or is_first_image:
            ProductVariantService.set_primary_image(variant=variant, image=image)
        logger.info("products.variant_image_added", extra={"variant_id": variant.pk, "image_id": image.pk})
        return image

    @staticmethod
    @transaction.atomic
    def add_image_file(*, variant, uploaded_by, uploaded_file, alt_text="", sort_order=0, make_primary=False):
        """Phase 23's own upload path — mirrors `ProductService.
        add_image_file` exactly (see that method's own docstring)."""
        from apps.documents.choices import StorageVisibility
        from apps.documents.constants import IMAGE_MIME_TYPES, MAX_PRODUCT_IMAGE_SIZE
        from apps.documents.services import upload_file

        file_obj = upload_file(
            tenant=variant.product.tenant, uploaded_by=uploaded_by, uploaded_file=uploaded_file,
            allowed_mime_types=IMAGE_MIME_TYPES, max_size=MAX_PRODUCT_IMAGE_SIZE, visibility=StorageVisibility.PUBLIC,
        )
        is_first_image = not variant.images.exists()
        image = ProductVariantImage(variant=variant, file=file_obj, alt_text=alt_text, sort_order=sort_order)
        image.full_clean()
        image.save()
        if make_primary or is_first_image:
            ProductVariantService.set_primary_image(variant=variant, image=image)
        logger.info("products.variant_image_uploaded", extra={"variant_id": variant.pk, "image_id": image.pk, "file_id": file_obj.pk})
        return image

    @staticmethod
    @transaction.atomic
    def set_primary_image(*, variant, image):
        if image.variant_id != variant.id:
            raise ApplicationError("This image does not belong to the given variant.")
        ProductVariantImage.objects.filter(variant=variant, is_primary=True).exclude(pk=image.pk).update(
            is_primary=False
        )
        if not image.is_primary:
            image.is_primary = True
            image.save(update_fields=["is_primary"])
        logger.info("products.variant_primary_image_changed", extra={"variant_id": variant.pk, "image_id": image.pk})
        return image

    @staticmethod
    @transaction.atomic
    def remove_image(*, variant, image):
        if image.variant_id != variant.id:
            raise ApplicationError("This image does not belong to the given variant.")
        file_obj = image.file
        image.delete()
        if file_obj is not None:
            from apps.documents.services import is_file_referenced, soft_delete_file

            if not is_file_referenced(file_obj):
                soft_delete_file(file_obj)
        logger.info("products.variant_image_removed", extra={"variant_id": variant.pk})


def generate_variant_combinations(*, product, attribute_options):
    """
    Pure combination generator (Phase 07 spec sections 39-41) — NOT
    wired to an HTTP endpoint in this phase (the spec explicitly doesn't
    require that yet: "do not necessarily expose bulk generation API...
    however, create reusable service logic"). Returns a list of
    attribute_pairs lists, each independently valid input to
    create_variant()'s `attribute_pairs` argument.

    `attribute_options`: {AttributeDefinition: [AttributeOption, ...]} —
    inactive options are the caller's responsibility to exclude; this
    function only computes the Cartesian product deterministically
    (sorted by attribute code, then option code) and never invents
    combinations the caller didn't ask for (spec section 41 — partial,
    non-Cartesian selections are supported simply by the caller passing
    a smaller `attribute_options` mapping or filtering the result).
    """
    import itertools

    if not attribute_options:
        return [[]]

    ordered_attributes = sorted(attribute_options.keys(), key=lambda a: a.code)
    ordered_options = [sorted(attribute_options[attr], key=lambda o: o.code) for attr in ordered_attributes]

    combinations = []
    for options_tuple in itertools.product(*ordered_options):
        combinations.append(list(zip(ordered_attributes, options_tuple)))
    return combinations

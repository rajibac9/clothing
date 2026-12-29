"""
Product service layer.

ARCHITECTURE NOTE (Phase 06 spec section 5 — tenant ownership pattern,
inspected before implementation): Product (and Category/Brand/Attribute)
inherit apps.tenants.models.TenantOwnedModel — a direct `tenant` FK —
rather than apps.businesses.models.BusinessOwnedModel (the Branch/
Warehouse pattern from Phase 05). A BusinessProfile is optional, deferred
registration paperwork (tax number, legal address); it is not a
prerequisite for a tenant to have a product catalog, and requiring one
first would add onboarding friction with no real benefit. Tenant is
already the operational boundary Phase 02 established, and
TenantOwnedModel's own original docstring (written in Phase 02) used
Product as its canonical example for exactly this reason — this is
that promise being kept, not a new decision.
"""

import logging

from django.db import transaction
from django.utils.text import slugify

from common.exceptions.exceptions import ApplicationError

from ..models import AttributeDataType, ImageRole, Product, ProductAttributeValue, ProductImage, ProductStatus
from .identifiers import check_barcode_unique_for_tenant, check_sku_unique_for_tenant

logger = logging.getLogger("erpfornepal.products")

# Deliberately explicit rather than inferred (Phase 06 spec section 67):
# ARCHIVED is terminal, and nothing skips straight to/from DRAFT once it
# has left that state — a product that was ever live doesn't quietly
# become a draft again.
VALID_STATUS_TRANSITIONS = {
    ProductStatus.DRAFT: {ProductStatus.ACTIVE, ProductStatus.ARCHIVED},
    ProductStatus.ACTIVE: {ProductStatus.INACTIVE, ProductStatus.ARCHIVED},
    ProductStatus.INACTIVE: {ProductStatus.ACTIVE, ProductStatus.ARCHIVED},
    ProductStatus.ARCHIVED: set(),
}


def _resolve_product_slug(tenant, name, preferred_slug=None):
    """See apps.products.services.category._resolve_category_slug for
    the full reasoning behind this pattern."""
    if preferred_slug:
        candidate = slugify(preferred_slug)
        if Product.objects.filter(tenant=tenant, slug__iexact=candidate).exists():
            raise ApplicationError(f"A product with slug '{candidate}' already exists in this tenant.")
        return candidate

    base = slugify(name)
    candidate = base
    suffix = 2
    while Product.objects.filter(tenant=tenant, slug__iexact=candidate).exists():
        candidate = f"{base}-{suffix}"
        suffix += 1
    return candidate


def _check_sku_unique(tenant, sku, *, exclude_pk=None):
    # Phase 07 extended this to also check ProductVariant.sku — a single
    # tenant-wide namespace of sellable-unit identifiers, not two
    # independent ones (spec section 12). See services/identifiers.py.
    check_sku_unique_for_tenant(tenant, sku, exclude_product_pk=exclude_pk)


def _check_barcode_unique(tenant, barcode, *, exclude_pk=None):
    check_barcode_unique_for_tenant(tenant, barcode, exclude_product_pk=exclude_pk)


def _validate_relation(tenant, obj, *, label, allow_system=False):
    """Shared ownership/active-state check for category/brand/unit.
    `allow_system` lets a NULL-tenant system Unit through (see
    apps.products.models.unit.Unit)."""
    if obj is None:
        return
    owner_ok = obj.tenant_id == tenant.id or (allow_system and obj.tenant_id is None)
    if not owner_ok:
        raise ApplicationError(f"This {label} does not belong to the current tenant.")
    if not obj.is_active:
        raise ApplicationError(f"Cannot assign an inactive {label} to a product.")


class ProductService:
    @staticmethod
    @transaction.atomic
    def create_product(*, tenant, name, sku, slug=None, category=None, brand=None, unit=None, attributes=None, **fields):
        _validate_relation(tenant, category, label="category")
        _validate_relation(tenant, brand, label="brand")
        _validate_relation(tenant, unit, label="unit", allow_system=True)
        _check_sku_unique(tenant, sku)
        _check_barcode_unique(tenant, fields.get("barcode"))

        product = Product(
            tenant=tenant,
            name=name,
            sku=sku,
            slug=_resolve_product_slug(tenant, name, slug),
            category=category,
            brand=brand,
            unit=unit,
            **fields,
        )
        product.full_clean(exclude=["tenant"])
        product.save()

        if attributes:
            ProductService.set_attribute_values(product=product, attribute_inputs=attributes)

        logger.info("products.product_created", extra={"product_id": product.pk, "tenant_id": tenant.pk})
        return product

    @staticmethod
    @transaction.atomic
    def update_product(*, product, category=..., brand=..., unit=..., sku=..., attributes=None, **fields):
        tenant = product.tenant

        if category is not ...:
            _validate_relation(tenant, category, label="category")
            product.category = category
        if brand is not ...:
            _validate_relation(tenant, brand, label="brand")
            product.brand = brand
        if unit is not ...:
            _validate_relation(tenant, unit, label="unit", allow_system=True)
            product.unit = unit
        if sku is not ...:
            _check_sku_unique(tenant, sku, exclude_pk=product.pk)
            product.sku = sku
        if "barcode" in fields:
            _check_barcode_unique(tenant, fields["barcode"], exclude_pk=product.pk)

        for field, value in fields.items():
            setattr(product, field, value)

        product.full_clean(exclude=["tenant"])
        product.save()

        if attributes is not None:
            ProductService.set_attribute_values(product=product, attribute_inputs=attributes)

        logger.info("products.product_updated", extra={"product_id": product.pk})
        return product

    @staticmethod
    @transaction.atomic
    def transition_status(*, product, new_status):
        allowed = VALID_STATUS_TRANSITIONS.get(product.status, set())
        if new_status not in allowed:
            raise ApplicationError(f"Cannot move a product from '{product.status}' to '{new_status}'.")
        product.status = new_status
        product.save(update_fields=["status", "updated_at"])
        logger.info("products.product_status_changed", extra={"product_id": product.pk, "status": new_status})
        return product

    @staticmethod
    def activate_product(*, product):
        return ProductService.transition_status(product=product, new_status=ProductStatus.ACTIVE)

    @staticmethod
    def deactivate_product(*, product):
        return ProductService.transition_status(product=product, new_status=ProductStatus.INACTIVE)

    @staticmethod
    def archive_product(*, product):
        return ProductService.transition_status(product=product, new_status=ProductStatus.ARCHIVED)

    # -- Attribute values --------------------------------------------------

    @staticmethod
    @transaction.atomic
    def set_attribute_values(*, product, attribute_inputs):
        """
        `attribute_inputs`: [{"attribute": <AttributeDefinition>, "value": <raw>}, ...]
        — the view/serializer has already resolved each attribute code to
        a real, tenant-owned AttributeDefinition instance; this just maps
        the raw value onto the correct typed column and validates it.
        Replaces the full set each call (simplest, unambiguous semantics
        for "these are this product's attribute values now").
        """
        product.attribute_values.all().delete()
        field_for_type = ProductAttributeValue._FIELD_FOR_TYPE
        for item in attribute_inputs:
            attribute = item["attribute"]
            if attribute.tenant_id != product.tenant_id:
                raise ApplicationError("This attribute does not belong to the current tenant.")
            value = ProductAttributeValue(product=product, attribute=attribute)
            setattr(value, field_for_type[attribute.data_type], item["value"])
            value.full_clean()
            value.save()
        return list(product.attribute_values.all())

    # -- Images --------------------------------------------------------------

    @staticmethod
    def _require_role_free(*, product, role, exclude_pk=None):
        """One front, one back, one shadow. Refused rather than swapped, so
        nobody loses a photo's place by uploading another."""
        if role not in ImageRole.single_roles():
            return
        if product.images.filter(role=role).exclude(pk=exclude_pk).exists():
            label = ImageRole(role).name.lower()
            raise ApplicationError(f"This product already has a {label} photo. Change or remove that one first.")

    @staticmethod
    @transaction.atomic
    def update_image(*, product, image, **fields):
        """Correct a photo's caption, order or role without uploading it again."""
        if image.product_id != product.id:
            raise ApplicationError("This image does not belong to the given product.")
        if "role" in fields:
            ProductService._require_role_free(product=product, role=fields["role"], exclude_pk=image.pk)
        for name, value in fields.items():
            setattr(image, name, value)
        image.full_clean()
        image.save(update_fields=list(fields) or None)
        logger.info("products.image_updated", extra={"product_id": product.pk, "image_id": image.pk})
        return image

    @staticmethod
    @transaction.atomic
    def add_image(*, product, image_url, alt_text="", sort_order=0, role=ImageRole.PHOTO, make_primary=False):
        ProductService._require_role_free(product=product, role=role)
        is_first_image = not product.images.exists()
        image = ProductImage(
            product=product, image_url=image_url, alt_text=alt_text, sort_order=sort_order, role=role
        )
        image.full_clean()
        image.save()
        if make_primary or is_first_image:
            ProductService.set_primary_image(product=product, image=image)
        logger.info("products.image_added", extra={"product_id": product.pk, "image_id": image.pk})
        return image

    @staticmethod
    @transaction.atomic
    def add_image_file(*, product, uploaded_by, uploaded_file, alt_text="", sort_order=0, role=ImageRole.PHOTO, make_primary=False):
        """Phase 23's own upload path — mirrors `add_image` exactly
        (same is_first_image/make_primary handling), except the image
        comes from a validated, checksummed upload
        (`apps.documents.services.upload_file`) rather than a bare URL.
        Always uploaded PUBLIC (spec section 32 — product media is
        e-commerce-facing by nature, never a private document)."""
        from apps.documents.choices import StorageVisibility
        from apps.documents.constants import IMAGE_MIME_TYPES, MAX_PRODUCT_IMAGE_SIZE
        from apps.documents.services import upload_file

        ProductService._require_role_free(product=product, role=role)
        file_obj = upload_file(
            tenant=product.tenant, uploaded_by=uploaded_by, uploaded_file=uploaded_file,
            allowed_mime_types=IMAGE_MIME_TYPES, max_size=MAX_PRODUCT_IMAGE_SIZE, visibility=StorageVisibility.PUBLIC,
        )
        is_first_image = not product.images.exists()
        image = ProductImage(product=product, file=file_obj, alt_text=alt_text, sort_order=sort_order, role=role)
        image.full_clean()
        image.save()
        if make_primary or is_first_image:
            ProductService.set_primary_image(product=product, image=image)
        logger.info("products.image_uploaded", extra={"product_id": product.pk, "image_id": image.pk, "file_id": file_obj.pk})
        return image

    @staticmethod
    @transaction.atomic
    def set_primary_image(*, product, image):
        if image.product_id != product.id:
            raise ApplicationError("This image does not belong to the given product.")
        # Clear any existing primary FIRST, in its own statement — same
        # reasoning as Branch/Warehouse's default-switching (Phase 05):
        # the partial unique constraint is checked per-statement, so
        # there's never a moment with two primary images at once.
        ProductImage.objects.filter(product=product, is_primary=True).exclude(pk=image.pk).update(is_primary=False)
        if not image.is_primary:
            image.is_primary = True
            image.save(update_fields=["is_primary"])
        logger.info("products.primary_image_changed", extra={"product_id": product.pk, "image_id": image.pk})
        return image

    @staticmethod
    @transaction.atomic
    def remove_image(*, product, image):
        if image.product_id != product.id:
            raise ApplicationError("This image does not belong to the given product.")
        file_obj = image.file
        image.delete()
        if file_obj is not None:
            # spec section 17 — check references before touching storage;
            # a shared file (unlikely here, but checked generically) never
            # gets removed out from under something else still using it.
            from apps.documents.services import is_file_referenced, soft_delete_file

            if not is_file_referenced(file_obj):
                soft_delete_file(file_obj)
        logger.info("products.image_removed", extra={"product_id": product.pk})

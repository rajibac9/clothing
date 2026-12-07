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
        existing = (
            product.variants.exclude(status=ProductStatus.ARCHIVED)
            .exclude(pk=exclude_variant_pk)
            .prefetch_related("attribute_values")
            .first()
        )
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
    conflict = (
        product.variants.exclude(status=ProductStatus.ARCHIVED)
        .filter(combination_signature=signature)
        .exclude(pk=exclude_variant_pk)
    )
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


def _sort_axes_for_retail(attributes):
    """
    Orders variant attributes so Size and Color appear in a consistent,
    intuitive retail order:
    - For SKU generation: Color first, then Size, then others alphabetically
      (e.g. TSHIRT-BLK-M).
    - For Matrix axes: Row = Size, Column = Color when both exist.
    """
    def sku_key(attr):
        code = attr.code.lower()
        if code in ("color", "colour"):
            return (0, code)
        if code == "size":
            return (1, code)
        return (2, code)

    return sorted(attributes, key=sku_key)


def _existing_tenant_skus_lower(tenant):
    from ..models import Product, ProductVariant

    p_skus = set(s.lower() for s in Product.objects.filter(tenant=tenant).values_list("sku", flat=True) if s)
    v_skus = set(
        s.lower() for s in ProductVariant.objects.filter(product__tenant=tenant).values_list("sku", flat=True) if s
    )
    return p_skus | v_skus


def _existing_tenant_barcodes_lower(tenant):
    from ..models import Product, ProductVariant

    p_bc = set(b.lower() for b in Product.objects.filter(tenant=tenant).exclude(barcode="").values_list("barcode", flat=True) if b)
    v_bc = set(
        b.lower()
        for b in ProductVariant.objects.filter(product__tenant=tenant).exclude(barcode="").values_list("barcode", flat=True)
        if b
    )
    return p_bc | v_bc


def _ean13_check_digit(twelve_digits: str) -> str:
    total = 0
    for idx, ch in enumerate(twelve_digits[:12]):
        digit = int(ch)
        total += digit if idx % 2 == 0 else digit * 3
    return str((10 - (total % 10)) % 10)


def generate_unique_barcode(*, tenant, seed_number: int = 1, taken_barcodes=None) -> str:
    """
    Generates a deterministic, tenant-unique 13-digit numeric barcode
    (200 internal retail prefix + 4-digit tenant prefix + 5-digit sequence +
    EAN-13 check digit) compatible with both Code128 and standard retail scanners.
    """
    if taken_barcodes is None:
        taken_barcodes = _existing_tenant_barcodes_lower(tenant)

    tenant_num = (tenant.pk or 1) % 10000
    seq = max(1, seed_number)
    while True:
        body = f"200{tenant_num:04d}{seq % 100000:05d}"
        candidate = body + _ean13_check_digit(body)
        if candidate.lower() not in taken_barcodes:
            taken_barcodes.add(candidate.lower())
            return candidate
        seq += 1


def format_variant_sku(*, product, attribute_pairs, sku_prefix=None, taken_skus=None) -> str:
    """
    Builds a deterministic SKU `{PREFIX}-{OPT1}-{OPT2}` (up to 64 chars)
    and resolves collisions against `taken_skus` by appending `-2`, `-3`, etc.
    """
    import re

    if taken_skus is None:
        taken_skus = _existing_tenant_skus_lower(product.tenant)

    base_prefix = (sku_prefix or product.sku or "VAR").strip().upper()
    base_prefix = re.sub(r"[^A-Z0-9-]+", "-", base_prefix).strip("-") or "VAR"

    ordered_pairs = sorted(
        attribute_pairs,
        key=lambda pair: (
            0 if pair[0].code.lower() in ("color", "colour") else (1 if pair[0].code.lower() == "size" else 2),
            pair[0].code.lower(),
        ),
    )
    parts = [base_prefix]
    for _, option in ordered_pairs:
        token = re.sub(r"[^A-Z0-9]+", "", (option.code or option.value).upper())[:10]
        if token:
            parts.append(token)

    raw_base = "-".join(parts)[:58]
    candidate = raw_base
    suffix = 2
    while candidate.lower() in taken_skus:
        suffix_str = f"-{suffix}"
        candidate = f"{raw_base[: 64 - len(suffix_str)]}{suffix_str}"
        suffix += 1

    taken_skus.add(candidate.lower())
    return candidate


def preview_bulk_variants(
    *,
    product,
    attribute_selections,
    sku_prefix=None,
    default_cost_price=None,
    default_selling_price=None,
    default_compare_at_price=None,
    auto_generate_barcodes=False,
):
    """
    Computes a preview of all Cartesian variant combinations for the
    given product and selected attribute options without writing to DB.
    Marks combinations that already exist on `product` with `already_exists=True`.
    """
    from ..models import AttributeDefinition, AttributeOption

    tenant = product.tenant
    if not attribute_selections:
        raise ApplicationError("Select at least one variant attribute and option to generate variants.")

    attribute_options = {}
    for sel in attribute_selections:
        attr = AttributeDefinition.objects.filter(tenant=tenant, public_id=sel["attribute_id"]).first()
        if attr is None:
            raise ApplicationError("One or more selected attributes do not exist in this tenant.")
        if not attr.is_variant_attribute or attr.data_type != AttributeDataType.CHOICE:
            raise ApplicationError(f"Attribute '{attr.name}' must be a variant-enabled CHOICE attribute.")
        option_ids = sel.get("option_ids") or []
        if not option_ids:
            continue
        options = list(
            AttributeOption.objects.filter(attribute=attr, public_id__in=option_ids, is_active=True).order_by(
                "sort_order", "value"
            )
        )
        if len(options) != len(set(str(oid) for oid in option_ids)):
            raise ApplicationError(f"One or more selected options for '{attr.name}' are invalid or inactive.")
        attribute_options[attr] = options

    if not attribute_options:
        raise ApplicationError("Select at least one active option to generate variants.")

    # Validate dimension consistency if product already has variants with attributes
    existing_variants = list(
        product.variants.exclude(status=ProductStatus.ARCHIVED)
        .prefetch_related("attribute_values__attribute", "attribute_values__option")
        .all()
    )
    if existing_variants:
        first_with_attrs = next((v for v in existing_variants if v.attribute_values.all()), None)
        if first_with_attrs is not None:
            expected_attr_ids = set(av.attribute_id for av in first_with_attrs.attribute_values.all())
            selected_attr_ids = set(a.id for a in attribute_options.keys())
            if expected_attr_ids and selected_attr_ids != expected_attr_ids:
                expected_names = ", ".join(
                    sorted(set(av.attribute.name for av in first_with_attrs.attribute_values.all()))
                )
                raise ApplicationError(
                    f"This product already uses variant attributes ({expected_names}). "
                    f"New variants must use the same attribute dimensions."
                )

    existing_by_sig = {v.combination_signature: v for v in existing_variants}
    taken_skus = _existing_tenant_skus_lower(tenant)
    taken_barcodes = _existing_tenant_barcodes_lower(tenant)

    # Preserve option sort_order rather than purely alphabetical code order
    ordered_attributes = _sort_axes_for_retail(list(attribute_options.keys()))
    ordered_option_lists = [attribute_options[attr] for attr in ordered_attributes]

    import itertools

    cost_val = default_cost_price if default_cost_price is not None else product.cost_price
    sell_val = default_selling_price if default_selling_price is not None else product.selling_price
    comp_val = default_compare_at_price if default_compare_at_price is not None else product.compare_at_price

    items = []
    existing_count = 0
    new_count = 0
    seq_base = ProductVariant.objects.filter(product__tenant=tenant).count() + 1

    for idx, options_tuple in enumerate(itertools.product(*ordered_option_lists)):
        pairs = list(zip(ordered_attributes, options_tuple))
        sig = compute_combination_signature([(a.code, o.code) for a, o in pairs])
        existing_var = existing_by_sig.get(sig)
        already_exists = existing_var is not None
        if already_exists:
            existing_count += 1
            sku = existing_var.sku
            barcode = existing_var.barcode
        else:
            new_count += 1
            sku = format_variant_sku(product=product, attribute_pairs=pairs, sku_prefix=sku_prefix, taken_skus=taken_skus)
            barcode = (
                generate_unique_barcode(tenant=tenant, seed_number=seq_base + idx, taken_barcodes=taken_barcodes)
                if auto_generate_barcodes
                else ""
            )

        items.append(
            {
                "combination_signature": sig,
                "label": " / ".join(o.value for _, o in pairs),
                "attributes": [
                    {
                        "attribute_id": str(a.public_id),
                        "attribute_code": a.code,
                        "attribute_name": a.name,
                        "option_id": str(o.public_id),
                        "option_code": o.code,
                        "option_value": o.value,
                    }
                    for a, o in pairs
                ],
                "sku": sku,
                "barcode": barcode,
                "cost_price": str(existing_var.cost_price if already_exists and existing_var.cost_price is not None else cost_val),
                "selling_price": str(
                    existing_var.selling_price if already_exists and existing_var.selling_price is not None else sell_val
                ),
                "compare_at_price": (
                    str(existing_var.compare_at_price)
                    if already_exists and existing_var.compare_at_price is not None
                    else (str(comp_val) if comp_val is not None else None)
                ),
                "already_exists": already_exists,
                "existing_variant_id": str(existing_var.public_id) if existing_var else None,
            }
        )

    return {
        "product_id": str(product.public_id),
        "product_name": product.name,
        "total_combinations": len(items),
        "new_combinations": new_count,
        "existing_combinations": existing_count,
        "items": items,
    }


@transaction.atomic
def bulk_create_variants(
    *,
    product,
    items,
    warehouse=None,
    actor=None,
    auto_generate_barcodes=False,
    skip_existing=True,
):
    """
    Transactionally creates multiple ProductVariant rows for `product`,
    optionally initializing InventoryItem, warehouse reorder_level, and
    opening stock movements in one atomic operation.
    """
    from decimal import Decimal
    from apps.inventory.models import InventoryBalance
    from apps.inventory.services import create_opening_stock, get_or_create_item
    from ..models import AttributeDefinition, AttributeOption

    tenant = product.tenant
    if not items:
        raise ApplicationError("Provide at least one variant item to create.")

    existing_by_sig = {
        v.combination_signature: v
        for v in product.variants.exclude(status=ProductStatus.ARCHIVED)
        .prefetch_related("attribute_values__attribute", "attribute_values__option")
        .all()
    }
    taken_skus = _existing_tenant_skus_lower(tenant)
    taken_barcodes = _existing_tenant_barcodes_lower(tenant)
    seq_base = ProductVariant.objects.filter(product__tenant=tenant).count() + 1

    created_variants = []
    skipped_variants = []

    for idx, item_data in enumerate(items):
        attr_inputs = item_data.get("attributes") or []
        if not attr_inputs:
            raise ApplicationError("Each bulk variant item must specify its attribute option pairs.")

        pairs = []
        for pair_in in attr_inputs:
            attr = AttributeDefinition.objects.filter(
                tenant=tenant, code__iexact=pair_in["attribute_code"]
            ).first()
            if attr is None:
                raise ApplicationError(f"Attribute '{pair_in['attribute_code']}' not found.")
            opt = AttributeOption.objects.filter(
                attribute=attr, code__iexact=pair_in["option_code"]
            ).first()
            if opt is None:
                raise ApplicationError(
                    f"Option '{pair_in['option_code']}' not found for attribute '{attr.name}'."
                )
            pairs.append((attr, opt))

        sig = compute_combination_signature([(a.code, o.code) for a, o in pairs])
        if sig in existing_by_sig:
            if skip_existing:
                skipped_variants.append(existing_by_sig[sig])
                continue
            raise ApplicationError(
                f"Variant combination '{' / '.join(o.value for _, o in pairs)}' already exists."
            )

        raw_sku = (item_data.get("sku") or "").strip()
        if raw_sku:
            sku = raw_sku
            taken_skus.add(sku.lower())
        else:
            sku = format_variant_sku(product=product, attribute_pairs=pairs, taken_skus=taken_skus)

        raw_barcode = (item_data.get("barcode") or "").strip()
        if raw_barcode:
            barcode = raw_barcode
            taken_barcodes.add(barcode.lower())
        elif auto_generate_barcodes:
            barcode = generate_unique_barcode(tenant=tenant, seed_number=seq_base + idx, taken_barcodes=taken_barcodes)
        else:
            barcode = ""

        status_val = item_data.get("status") or ProductStatus.ACTIVE
        if status_val not in (ProductStatus.DRAFT, ProductStatus.ACTIVE, ProductStatus.INACTIVE):
            status_val = ProductStatus.ACTIVE

        variant = ProductVariantService.create_variant(
            product=product,
            sku=sku,
            barcode=barcode,
            cost_price=item_data.get("cost_price"),
            selling_price=item_data.get("selling_price"),
            compare_at_price=item_data.get("compare_at_price"),
            status=status_val,
            attribute_pairs=pairs,
            metadata=item_data.get("metadata") or {},
        )
        existing_by_sig[sig] = variant
        created_variants.append(variant)

        inv_item = get_or_create_item(product=product, variant=variant)
        opening_qty = item_data.get("opening_stock")
        reorder_level = item_data.get("reorder_level")

        if warehouse is not None:
            if opening_qty is not None and Decimal(str(opening_qty)) > 0:
                create_opening_stock(
                    warehouse=warehouse,
                    product=product,
                    variant=variant,
                    quantity=Decimal(str(opening_qty)),
                    performed_by=actor,
                    reason="Bulk variant creation opening stock",
                )
            if reorder_level is not None and Decimal(str(reorder_level)) >= 0:
                balance, _ = InventoryBalance.objects.get_or_create(
                    warehouse=warehouse,
                    item=inv_item,
                    defaults={"reorder_level": Decimal(str(reorder_level))},
                )
                if balance.reorder_level != Decimal(str(reorder_level)):
                    balance.reorder_level = Decimal(str(reorder_level))
                    balance.save(update_fields=["reorder_level", "updated_at"])

    logger.info(
        "products.variants_bulk_created",
        extra={
            "product_id": product.pk,
            "created_count": len(created_variants),
            "skipped_count": len(skipped_variants),
        },
    )
    return {
        "created_count": len(created_variants),
        "skipped_count": len(skipped_variants),
        "variants": created_variants,
    }


@transaction.atomic
def delete_or_archive_variant(*, variant) -> str:
    """
    Deletes a single ProductVariant cleanly:
    - If the variant has no historical ledger records (StockMovement,
      SalesOrderLine, PurchaseOrderLine, StockTransferLine, StockCountLine,
      StockReservation), removes any empty InventoryBalance/InventoryItem
      rows and hard-deletes the ProductVariant from the database.
    - If the variant is referenced by historical transactions/movements,
      archives the variant (`status=ARCHIVED`), deactivates its
      InventoryBalance rows (`is_active=False`), and frees its SKU,
      barcode, and combination_signature so the user can freely recreate
      that Size/Color or SKU in the future without preserving stale
      uniqueness collisions.
    Returns `"hard_deleted"` or `"archived"`.
    """
    from apps.inventory.models import (
        InventoryBalance,
        InventoryItem,
        StockCountLine,
        StockMovement,
        StockReservation,
        StockTransferLine,
    )
    from apps.pos.models import POSCartItem, POSCartStatus
    from apps.purchasing.models import PurchaseOrderLine
    from apps.sales.models import SalesOrderLine

    # Remove from any uncompleted draft POS carts
    POSCartItem.objects.filter(variant=variant, cart__status=POSCartStatus.DRAFT).delete()

    inv_item = InventoryItem.objects.filter(variant=variant).first()
    has_inventory_history = False
    if inv_item is not None:
        has_inventory_history = (
            StockMovement.objects.filter(item=inv_item).exists()
            or StockTransferLine.objects.filter(item=inv_item).exists()
            or StockCountLine.objects.filter(item=inv_item).exists()
            or StockReservation.objects.filter(item=inv_item).exists()
        )

    has_order_history = (
        SalesOrderLine.objects.filter(variant=variant).exists()
        or PurchaseOrderLine.objects.filter(variant=variant).exists()
        or POSCartItem.objects.filter(variant=variant).exists()
    )

    if not has_inventory_history and not has_order_history:
        if inv_item is not None:
            InventoryBalance.objects.filter(item=inv_item).delete()
            inv_item.delete()
        for img in list(variant.images.all()):
            ProductVariantService.remove_image(variant=variant, image=img)
        vid = variant.pk
        pid = variant.product_id
        variant.delete()
        logger.info("products.variant_hard_deleted", extra={"variant_id": vid, "product_id": pid})
        return "hard_deleted"

    # Referenced in ledger history -> archive & free unique identifiers
    if inv_item is not None:
        InventoryBalance.objects.filter(item=inv_item).update(is_active=False)

    arch_tag = f"ARCH-{variant.pk}"
    if not variant.sku.endswith(arch_tag):
        variant.sku = f"{variant.sku[: 63 - len(arch_tag)]}-{arch_tag}"
    variant.barcode = ""
    if not variant.combination_signature.startswith(f"archived:{variant.pk}:"):
        variant.combination_signature = f"archived:{variant.pk}:{variant.combination_signature}"[:500]
    variant.status = ProductStatus.ARCHIVED
    variant.save(update_fields=["sku", "barcode", "combination_signature", "status", "updated_at"])
    logger.info("products.variant_archived_and_freed", extra={"variant_id": variant.pk, "product_id": variant.product_id})
    return "archived"


@transaction.atomic
def bulk_delete_variants(*, product, variant_ids=None, delete_all=False):
    """
    Deletes a single, selected list, or all non-archived variants of `product`.
    """
    qs = product.variants.exclude(status=ProductStatus.ARCHIVED)
    if not delete_all:
        if not variant_ids:
            raise ApplicationError("Select at least one variant to delete, or set delete_all=True.")
        qs = qs.filter(public_id__in=variant_ids)

    targets = list(qs)
    hard_deleted_count = 0
    archived_count = 0

    for variant in targets:
        outcome = delete_or_archive_variant(variant=variant)
        if outcome == "hard_deleted":
            hard_deleted_count += 1
        else:
            archived_count += 1

    remaining_count = product.variants.exclude(status=ProductStatus.ARCHIVED).count()
    return {
        "deleted_count": hard_deleted_count + archived_count,
        "hard_deleted_count": hard_deleted_count,
        "archived_count": archived_count,
        "remaining_variants_count": remaining_count,
    }


def get_product_variant_matrix(*, product, warehouse=None, branch=None, can_view_cost=False):
    """
    Returns the product's variant matrix (2D Size x Color grid when 2 axes
    are present, 1D or N-D fallback otherwise) enriched with real-time
    warehouse stock balances.
    """
    from decimal import Decimal
    from apps.inventory.models import InventoryBalance

    variants = list(
        product.variants.exclude(status=ProductStatus.ARCHIVED)
        .select_related("product")
        .prefetch_related("images", "attribute_values__attribute", "attribute_values__option")
        .order_by("sku")
    )

    balances_qs = InventoryBalance.objects.filter(
        item__product=product,
        item__variant__isnull=False,
        is_active=True,
    ).select_related("warehouse", "warehouse__branch", "item")

    if warehouse is not None:
        balances_qs = balances_qs.filter(warehouse=warehouse)
    if branch is not None:
        balances_qs = balances_qs.filter(warehouse__branch=branch)

    stock_by_variant_id = {}
    for b in balances_qs:
        vid = b.item.variant_id
        entry = stock_by_variant_id.setdefault(
            vid,
            {
                "on_hand_quantity": Decimal("0"),
                "reserved_quantity": Decimal("0"),
                "available_quantity": Decimal("0"),
                "reorder_level": Decimal("0"),
                "is_low_stock": False,
                "warehouses": [],
            },
        )
        entry["on_hand_quantity"] += b.on_hand_quantity
        entry["reserved_quantity"] += b.reserved_quantity
        entry["available_quantity"] += b.available_quantity
        if b.reorder_level > entry["reorder_level"]:
            entry["reorder_level"] = b.reorder_level
        if b.is_low_stock:
            entry["is_low_stock"] = True
        entry["warehouses"].append(
            {
                "balance_id": str(b.public_id),
                "warehouse_id": str(b.warehouse.public_id),
                "warehouse_name": b.warehouse.name,
                "branch_id": str(b.warehouse.branch.public_id) if b.warehouse.branch_id else None,
                "branch_name": b.warehouse.branch.name if b.warehouse.branch_id else None,
                "on_hand_quantity": str(b.on_hand_quantity),
                "reserved_quantity": str(b.reserved_quantity),
                "available_quantity": str(b.available_quantity),
                "reorder_level": str(b.reorder_level),
                "is_low_stock": b.is_low_stock,
            }
        )

    axes_map = {}
    options_by_attr_code = {}

    for v in variants:
        for av in v.attribute_values.all():
            attr = av.attribute
            opt = av.option
            if attr.code not in axes_map:
                axes_map[attr.code] = {
                    "id": str(attr.public_id),
                    "code": attr.code,
                    "name": attr.name,
                }
            opt_dict = options_by_attr_code.setdefault(attr.code, {})
            if opt.code not in opt_dict:
                opt_dict[opt.code] = {
                    "id": str(opt.public_id),
                    "code": opt.code,
                    "value": opt.value,
                    "sort_order": opt.sort_order,
                }

    # Order axes: Row = Size (if present), Col = Color (if present), then others
    def axis_sort_key(code):
        c = code.lower()
        if c == "size":
            return (0, c)
        if c in ("color", "colour"):
            return (1, c)
        return (2, c)

    axes = []
    for code in sorted(axes_map.keys(), key=axis_sort_key):
        axis_info = dict(axes_map[code])
        axis_info["options"] = sorted(
            options_by_attr_code.get(code, {}).values(),
            key=lambda o: (o["sort_order"], o["value"]),
        )
        axes.append(axis_info)

    row_axis = axes[0] if len(axes) >= 1 else None
    col_axis = axes[1] if len(axes) >= 2 else None

    cells = {}
    serialized_variants = []
    total_on_hand = Decimal("0")
    total_reserved = Decimal("0")
    total_available = Decimal("0")
    low_stock_count = 0
    out_of_stock_count = 0
    active_count = 0

    for v in variants:
        if v.status == ProductStatus.ACTIVE:
            active_count += 1
        st = stock_by_variant_id.get(
            v.id,
            {
                "on_hand_quantity": Decimal("0"),
                "reserved_quantity": Decimal("0"),
                "available_quantity": Decimal("0"),
                "reorder_level": Decimal("0"),
                "is_low_stock": False,
                "warehouses": [],
            },
        )
        on_hand = st["on_hand_quantity"]
        reserved = st["reserved_quantity"]
        available = st["available_quantity"]
        total_on_hand += on_hand
        total_reserved += reserved
        total_available += available

        is_out = on_hand <= 0
        is_low = st["is_low_stock"] or (st["reorder_level"] > 0 and on_hand <= st["reorder_level"])
        if is_out:
            out_of_stock_count += 1
        elif is_low:
            low_stock_count += 1

        attr_list = []
        attr_by_code = {}
        for av in v.attribute_values.all():
            attr_by_code[av.attribute.code] = av.option.code
            attr_list.append(
                {
                    "attribute_code": av.attribute.code,
                    "attribute_name": av.attribute.name,
                    "option_code": av.option.code,
                    "option_value": av.option.value,
                }
            )

        v_dict = {
            "id": str(v.public_id),
            "product_id": str(product.public_id),
            "sku": v.sku,
            "barcode": v.barcode,
            "display_name": v.display_name,
            "status": v.status,
            "is_effectively_active": v.is_effectively_active,
            "selling_price": str(v.selling_price) if v.selling_price is not None else None,
            "compare_at_price": str(v.compare_at_price) if v.compare_at_price is not None else None,
            "effective_selling_price": str(v.effective_selling_price),
            "effective_compare_at_price": (
                str(v.effective_compare_at_price) if v.effective_compare_at_price is not None else None
            ),
            "attributes": attr_list,
            "on_hand_quantity": str(on_hand),
            "reserved_quantity": str(reserved),
            "available_quantity": str(available),
            "reorder_level": str(st["reorder_level"]),
            "is_low_stock": is_low,
            "is_out_of_stock": is_out,
            "warehouses": st["warehouses"],
        }
        if can_view_cost:
            v_dict["cost_price"] = str(v.cost_price) if v.cost_price is not None else None
            v_dict["effective_cost_price"] = str(v.effective_cost_price)

        serialized_variants.append(v_dict)

        if row_axis and col_axis and len(axes) == 2:
            r_code = attr_by_code.get(row_axis["code"])
            c_code = attr_by_code.get(col_axis["code"])
            if r_code and c_code:
                cells[f"{r_code}:{c_code}"] = v_dict
        elif row_axis and len(axes) == 1:
            r_code = attr_by_code.get(row_axis["code"])
            if r_code:
                cells[r_code] = v_dict

    return {
        "product_id": str(product.public_id),
        "product_name": product.name,
        "product_sku": product.sku,
        "has_variants": bool(serialized_variants),
        "axes": axes,
        "row_axis": row_axis,
        "col_axis": col_axis,
        "cells": cells,
        "variants": serialized_variants,
        "totals": {
            "total_variants": len(serialized_variants),
            "active_variants": active_count,
            "total_on_hand": str(total_on_hand),
            "total_reserved": str(total_reserved),
            "total_available": str(total_available),
            "low_stock_variants": low_stock_count,
            "out_of_stock_variants": out_of_stock_count,
        },
    }

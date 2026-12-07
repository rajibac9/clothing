"""
Shared SKU/barcode uniqueness checks spanning BOTH Product and
ProductVariant. Phase 07 spec section 12 explicitly requires "Product
and variant SKU conflicts are handled correctly" — a single tenant-wide
namespace of sellable-unit identifiers, not two tables that could each
independently claim the same code without ever noticing the other.

Same reasoning as every other explicit-check in this app (see
apps.products.services.category._resolve_category_slug): Django's
Python-level unique validation doesn't reliably cover the
expression-based UniqueConstraint(Lower(...), ...) pattern this project
uses, and here it's additionally a genuinely cross-table check no single
DB constraint could express anyway.
"""

from common.exceptions.exceptions import ApplicationError


def check_sku_unique_for_tenant(tenant, sku, *, exclude_product_pk=None, exclude_variant_pk=None):
    from ..models import Product, ProductVariant

    product_qs = Product.objects.filter(tenant=tenant, sku__iexact=sku)
    if exclude_product_pk is not None:
        product_qs = product_qs.exclude(pk=exclude_product_pk)
    if product_qs.exists():
        raise ApplicationError(f"SKU '{sku}' is already used by another product in this tenant.")

    variant_qs = ProductVariant.objects.filter(product__tenant=tenant, sku__iexact=sku)
    if exclude_variant_pk is not None:
        variant_qs = variant_qs.exclude(pk=exclude_variant_pk)
    if variant_qs.exists():
        raise ApplicationError(f"SKU '{sku}' is already used by another variant in this tenant.")


def check_barcode_unique_for_tenant(tenant, barcode, *, exclude_product_pk=None, exclude_variant_pk=None):
    if not barcode:
        return

    from ..models import Product, ProductVariant

    product_qs = Product.objects.filter(tenant=tenant, barcode__iexact=barcode)
    if exclude_product_pk is not None:
        product_qs = product_qs.exclude(pk=exclude_product_pk)
    if product_qs.exists():
        raise ApplicationError(f"Barcode '{barcode}' is already used by another product in this tenant.")

    variant_qs = ProductVariant.objects.filter(product__tenant=tenant, barcode__iexact=barcode)
    if exclude_variant_pk is not None:
        variant_qs = variant_qs.exclude(pk=exclude_variant_pk)
    if variant_qs.exists():
        raise ApplicationError(f"Barcode '{barcode}' is already used by another variant in this tenant.")

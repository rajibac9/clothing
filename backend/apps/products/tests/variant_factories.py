from apps.products.services import AttributeOptionService, AttributeService, ProductVariantService

from .factories import make_category, make_product, make_tenant_with_owner, make_unit  # noqa: F401


def make_variant_attribute(tenant, name="Color", choices=("Black", "White")):
    """
    Creates an AttributeDefinition marked usable for variants, plus one
    AttributeOption per given choice. Returns (attribute, {label: option}).

    Passes the SAME labels into the legacy `choices` JSON field too —
    Phase 06's AttributeDefinition.clean() still requires a non-empty
    `choices` list for any CHOICE-type attribute, since that validation
    wasn't relaxed when AttributeOption was added (see
    apps/products/models/attribute.py's module docstring for the
    documented overlap this creates). Real API callers hit the same
    requirement, not just this test factory.
    """
    attribute = AttributeService.create_attribute(
        tenant=tenant, name=name, data_type="choice", is_variant_attribute=True, choices=list(choices)
    )
    options = {label: AttributeOptionService.create_option(attribute=attribute, value=label) for label in choices}
    return attribute, options


def make_variant(product, sku=None, attribute_pairs=None, **fields):
    import uuid

    sku = sku or f"VAR-{uuid.uuid4().hex[:8].upper()}"
    return ProductVariantService.create_variant(
        product=product, sku=sku, attribute_pairs=attribute_pairs or [], **fields
    )

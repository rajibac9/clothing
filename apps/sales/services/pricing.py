"""
Base selling-price resolution (Phase 12 spec section 17). NOT a pricing
engine — the full Promotions/discount-rules engine is explicitly out of
scope for this phase. This wraps the ALREADY-EXISTING price-inheritance
logic Phase 07 built (`ProductVariant.effective_selling_price`,
`Product.selling_price`) in one stable call site, so nothing in Sales
computes "which price applies" ad hoc.
"""


def get_effective_selling_price(*, product, variant=None):
    if variant is not None:
        return variant.effective_selling_price
    return product.selling_price

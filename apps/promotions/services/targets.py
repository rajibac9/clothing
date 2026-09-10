"""
Attach/detach a promotion target (Phase 19 spec sections 11-20, 59).
Every function here validates the target's own tenant against the
promotion's tenant before ever creating a row (Development Rule 12 —
never trust a client-supplied id), and only while the promotion is still
DRAFT — the same "targeting is part of the commercial identity, frozen
once activated" reasoning `services/promotions.py:RESTRICTED_AFTER_
ACTIVATION_FIELDS` already applies to the scope fields themselves.
"""

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import (
    PromotionStatus,
    PromotionBrandTarget,
    PromotionBranchTarget,
    PromotionCategoryTarget,
    PromotionCustomerGroupTarget,
    PromotionCustomerTarget,
    PromotionProductTarget,
    PromotionVariantTarget,
)


def _require_draft(promotion):
    if promotion.status != PromotionStatus.DRAFT:
        raise ApplicationError("Targets can only be changed while the promotion is DRAFT.")


@transaction.atomic
def add_product_target(*, promotion, product):
    _require_draft(promotion)
    if product.tenant_id != promotion.business.tenant_id:
        raise ApplicationError("This product does not belong to the current tenant.")
    target, _ = PromotionProductTarget.objects.get_or_create(promotion=promotion, product=product)
    return target


@transaction.atomic
def add_variant_target(*, promotion, variant):
    _require_draft(promotion)
    if variant.product.tenant_id != promotion.business.tenant_id:
        raise ApplicationError("This variant does not belong to the current tenant.")
    target, _ = PromotionVariantTarget.objects.get_or_create(promotion=promotion, variant=variant)
    return target


@transaction.atomic
def add_category_target(*, promotion, category):
    _require_draft(promotion)
    if category.tenant_id != promotion.business.tenant_id:
        raise ApplicationError("This category does not belong to the current tenant.")
    target, _ = PromotionCategoryTarget.objects.get_or_create(promotion=promotion, category=category)
    return target


@transaction.atomic
def add_brand_target(*, promotion, brand):
    _require_draft(promotion)
    if brand.tenant_id != promotion.business.tenant_id:
        raise ApplicationError("This brand does not belong to the current tenant.")
    target, _ = PromotionBrandTarget.objects.get_or_create(promotion=promotion, brand=brand)
    return target


@transaction.atomic
def add_customer_target(*, promotion, customer):
    _require_draft(promotion)
    if customer.tenant_id != promotion.business.tenant_id:
        raise ApplicationError("This customer does not belong to the current tenant.")
    target, _ = PromotionCustomerTarget.objects.get_or_create(promotion=promotion, customer=customer)
    return target


@transaction.atomic
def add_customer_group_target(*, promotion, customer_group):
    _require_draft(promotion)
    if customer_group.tenant_id != promotion.business.tenant_id:
        raise ApplicationError("This customer group does not belong to the current tenant.")
    target, _ = PromotionCustomerGroupTarget.objects.get_or_create(promotion=promotion, customer_group=customer_group)
    return target


@transaction.atomic
def add_branch_target(*, promotion, branch):
    _require_draft(promotion)
    if branch.business_id != promotion.business_id:
        raise ApplicationError("This branch does not belong to the same business as the promotion.")
    target, _ = PromotionBranchTarget.objects.get_or_create(promotion=promotion, branch=branch)
    return target


@transaction.atomic
def remove_target(*, target):
    _require_draft(target.promotion)
    target.delete()

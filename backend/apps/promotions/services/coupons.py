"""
CouponCode CRUD (Phase 19 spec sections 27-28).
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import CouponCode

logger = logging.getLogger("erpfornepal.promotions")


@transaction.atomic
def create_coupon(*, promotion, created_by=None, code, **fields):
    if promotion.business_id is None:
        raise ApplicationError("Promotion has no business.")
    coupon = CouponCode(business=promotion.business, promotion=promotion, code=code, created_by=created_by, **fields)
    coupon.full_clean()
    coupon.save()
    logger.info("promotions.coupon_created", extra={"coupon_id": coupon.pk, "promotion_id": promotion.pk})
    return coupon


@transaction.atomic
def update_coupon(*, coupon, **fields):
    for field, value in fields.items():
        setattr(coupon, field, value)
    coupon.full_clean()
    coupon.save()
    logger.info("promotions.coupon_updated", extra={"coupon_id": coupon.pk})
    return coupon


@transaction.atomic
def activate_coupon(*, coupon):
    coupon.is_active = True
    coupon.save(update_fields=["is_active", "updated_at"])
    logger.info("promotions.coupon_activated", extra={"coupon_id": coupon.pk})
    return coupon


@transaction.atomic
def deactivate_coupon(*, coupon):
    coupon.is_active = False
    coupon.save(update_fields=["is_active", "updated_at"])
    logger.info("promotions.coupon_deactivated", extra={"coupon_id": coupon.pk})
    return coupon


@transaction.atomic
def delete_coupon(*, coupon):
    if coupon.usages.exists():
        raise ApplicationError("Cannot delete a coupon that has already been used — deactivate it instead.")
    coupon.delete()

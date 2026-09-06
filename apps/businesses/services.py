"""
BusinessProfile service layer — the one place profile creation/update
runs, so it stays transactional and validated regardless of caller.
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from .models import BusinessProfile

logger = logging.getLogger("erpfornepal.businesses")


class BusinessProfileService:
    @staticmethod
    @transaction.atomic
    def create_profile(*, tenant, **fields):
        if BusinessProfile.objects.filter(tenant=tenant).exists():
            raise ApplicationError("This tenant already has a business profile.")
        profile = BusinessProfile(tenant=tenant, **fields)
        profile.full_clean()
        profile.save()
        logger.info("businesses.profile_created", extra={"tenant_id": str(tenant.public_id)})
        return profile

    @staticmethod
    @transaction.atomic
    def update_profile(*, profile, **fields):
        for field, value in fields.items():
            setattr(profile, field, value)
        profile.full_clean()
        profile.save()
        logger.info("businesses.profile_updated", extra={"tenant_id": str(profile.tenant.public_id)})
        return profile

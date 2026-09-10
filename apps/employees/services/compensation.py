"""
EmployeeCompensationProfile service layer (Phase 18 spec section 19).
Creating a new profile automatically closes out the previous ACTIVE one
(sets its `effective_to` to the day before the new one starts,
deactivates it) — an effective-dated succession, never two active
profiles at once. NEVER logs the actual `base_salary` value — only ids
(spec's own repeated "compensation is highly sensitive" instruction).
"""

import logging
from datetime import timedelta

from django.db import models, transaction

from common.exceptions.exceptions import ApplicationError

from ..models import EmployeeCompensationProfile

logger = logging.getLogger("erpfornepal.employees")


@transaction.atomic
def create_compensation_profile(*, employee, base_salary, currency, effective_from, created_by=None, **fields):
    # Normalize a plain ISO string (as every serializer/API caller sends)
    # to a real `date` before comparing — `current.effective_from` is
    # always already a `date` once loaded from the DB, and a raw string
    # vs. `date` comparison raises TypeError rather than comparing sanely.
    effective_from = models.DateField().to_python(effective_from)

    current = EmployeeCompensationProfile.objects.select_for_update().filter(employee=employee, is_active=True).first()
    if current is not None:
        if effective_from <= current.effective_from:
            raise ApplicationError("effective_from must be after the current compensation profile's own effective_from date.")
        current.effective_to = effective_from - timedelta(days=1)
        current.is_active = False
        current.save(update_fields=["effective_to", "is_active", "updated_at"])

    profile = EmployeeCompensationProfile(
        employee=employee, base_salary=base_salary, currency=currency, effective_from=effective_from, created_by=created_by, **fields,
    )
    profile.full_clean()
    profile.save()
    logger.info("employees.compensation_changed", extra={"employee_id": employee.pk, "profile_id": profile.pk, "action": "created"})
    return profile


@transaction.atomic
def update_compensation_profile(*, profile, **fields):
    for field, value in fields.items():
        setattr(profile, field, value)
    profile.full_clean()
    profile.save()
    logger.info("employees.compensation_changed", extra={"profile_id": profile.pk, "action": "updated"})
    return profile

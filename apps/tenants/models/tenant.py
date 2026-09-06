"""
Tenant — the isolated business account/workspace using ERPFORNEPAL.

This is the platform's own record of a customer business; it is not
itself "tenant-owned" data (there's no tenant a Tenant belongs to — it
IS the isolation boundary), so unlike future business models it does not
inherit TenantOwnedModel. See models/base.py for that base class.
"""

import uuid
from zoneinfo import available_timezones

from django.core.exceptions import ValidationError
from django.core.validators import RegexValidator
from django.db import models

from .choices import MembershipStatus, TenantStatus

COUNTRY_CODE_VALIDATOR = RegexValidator(
    r"^[A-Z]{2}$", "Must be a 2-letter uppercase ISO 3166-1 country code, e.g. 'NP'."
)
CURRENCY_CODE_VALIDATOR = RegexValidator(
    r"^[A-Z]{3}$", "Must be a 3-letter uppercase ISO 4217 currency code, e.g. 'NPR'."
)
LANGUAGE_CODE_VALIDATOR = RegexValidator(
    r"^[a-z]{2}(-[A-Z]{2})?$", "Must be a valid language code, e.g. 'en' or 'en-US'."
)


def validate_timezone(value):
    if value not in available_timezones():
        raise ValidationError(f"{value!r} is not a recognized IANA timezone name.")


class TenantQuerySet(models.QuerySet):
    def for_user(self, user):
        """
        Tenants where `user` holds an ACTIVE membership.

        This is the ONLY sanctioned way to answer "which businesses can
        this user see" — request-handling code must never filter tenants
        by any other means (e.g. trusting a client-supplied tenant list).
        """
        if user is None or not getattr(user, "is_authenticated", False):
            return self.none()
        return self.filter(
            memberships__user=user,
            memberships__status=MembershipStatus.ACTIVE,
        ).distinct()

    def accessible(self):
        """Tenants whose own lifecycle status permits normal operation."""
        return self.filter(status__in=TenantStatus.accessible_statuses())


class TenantManager(models.Manager):
    def get_queryset(self):
        return TenantQuerySet(self.model, using=self._db)

    def for_user(self, user):
        return self.get_queryset().for_user(user)

    def accessible(self):
        return self.get_queryset().accessible()


class Tenant(models.Model):
    """A single business/store using the ERP."""

    public_id = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True,
        help_text=(
            "Stable external identifier. Used in URLs and API responses "
            "instead of the internal primary key, which is never exposed."
        ),
    )
    name = models.CharField(max_length=255, help_text="Trading name shown throughout the product.")
    slug = models.SlugField(
        max_length=255,
        unique=True,
        help_text="URL-safe identifier derived from name. Immutable after creation.",
    )
    legal_name = models.CharField(
        max_length=255, blank=True, help_text="Registered legal name, if different from the trading name."
    )
    email = models.EmailField(blank=True, help_text="Primary business contact email.")
    phone = models.CharField(max_length=32, blank=True)
    logo = models.URLField(
        blank=True,
        help_text=(
            "URL of an externally-hosted logo image. Direct file upload "
            "(storage backend, validation, thumbnailing) is deferred to a "
            "future media-handling phase."
        ),
    )

    country = models.CharField(max_length=2, blank=True, validators=[COUNTRY_CODE_VALIDATOR])
    timezone = models.CharField(max_length=64, default="UTC", validators=[validate_timezone])
    currency = models.CharField(max_length=3, default="NPR", validators=[CURRENCY_CODE_VALIDATOR])
    language = models.CharField(max_length=10, default="en", validators=[LANGUAGE_CODE_VALIDATOR])

    status = models.CharField(
        max_length=16,
        choices=TenantStatus.choices,
        default=TenantStatus.TRIAL,
        db_index=True,
    )

    # Free-form extension point for future business configuration (tax
    # rules, invoice numbering, receipt formatting, business hours, ...)
    # so inventing a new setting doesn't require a schema migration each
    # time. Once a concrete shape stabilizes and is actually read by
    # business logic, promote it to a dedicated model/typed fields.
    settings = models.JSONField(default=dict, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = TenantManager()

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["status"]),
        ]

    def __str__(self):
        return self.name

    @property
    def is_accessible(self):
        """Whether this tenant's own lifecycle status permits normal operation."""
        return self.status in TenantStatus.accessible_statuses()

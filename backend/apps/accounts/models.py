"""
Custom user model — email-based authentication, no username.

This is Phase 03's one genuinely hard-to-reverse decision (swapping
AUTH_USER_MODEL after Phase 01/02 already migrated against Django's
default auth.User) — see the Phase 03 report for how the migration was
handled safely. Everything downstream (apps.tenants.models.TenantMembership,
serializers, tests) was already written against `settings.AUTH_USER_MODEL`
/ `get_user_model()` rather than a hardcoded `auth.User`, so this swap
required no changes to Phase 02's own model code.
"""

import uuid

from django.contrib.auth.base_user import AbstractBaseUser
from django.contrib.auth.models import PermissionsMixin
from django.db import models

from .managers import UserManager


class UserStatus(models.TextChoices):
    """
    Account lifecycle — distinct from TenantMembership.status
    (apps.tenants.models.MembershipStatus): this describes the *platform*
    account itself, independent of which businesses it belongs to. A
    SUSPENDED user can't log in anywhere; a user with a SUSPENDED
    membership in one tenant can still log in and use other tenants they
    belong to.
    """

    ACTIVE = "active", "Active"
    INACTIVE = "inactive", "Inactive"
    SUSPENDED = "suspended", "Suspended"


class User(AbstractBaseUser, PermissionsMixin):
    public_id = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True,
        help_text="Stable external identifier. Used in API responses instead of the internal primary key.",
    )
    email = models.EmailField(unique=True, db_index=True)
    first_name = models.CharField(max_length=150, blank=True)
    last_name = models.CharField(max_length=150, blank=True)
    phone = models.CharField(max_length=32, blank=True)

    status = models.CharField(
        max_length=16,
        choices=UserStatus.choices,
        default=UserStatus.ACTIVE,
        help_text="Source of truth for account lifecycle. `is_active` is kept in sync with this automatically.",
    )
    # Required by Django's auth machinery (ModelBackend.user_can_authenticate,
    # admin login, etc.) — kept as a derived mirror of `status` rather than
    # an independent field so there is exactly one source of truth.
    is_active = models.BooleanField(default=True, editable=False)
    is_staff = models.BooleanField(
        default=False, help_text="Grants access to the Django admin site."
    )

    email_verified_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="When the email address was verified. Null means unverified. "
        "A timestamp rather than a bare boolean so verification can be audited.",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    class Meta:
        ordering = ["email"]

    def __str__(self):
        return self.email

    def save(self, *args, **kwargs):
        if self.email:
            # Defense in depth: normalize even if a caller bypassed
            # UserManager (e.g. Django Admin's user form constructs and
            # saves a model instance directly, not via create_user()).
            self.email = self.__class__.objects.normalize_email(self.email).lower()
        self.is_active = self.status == UserStatus.ACTIVE

        # A caller that passes update_fields=["status"] (e.g. suspending
        # a user) would otherwise silently persist the OLD is_active
        # value — it's recomputed above on this in-memory instance, but
        # Django's UPDATE only writes columns named in update_fields.
        # Suspension needs to take effect immediately (JWTAuthentication
        # checks is_active on every request), so is_active always rides
        # along with any explicit update_fields.
        update_fields = kwargs.get("update_fields")
        if update_fields is not None:
            kwargs["update_fields"] = set(update_fields) | {"is_active"}

        super().save(*args, **kwargs)

    def get_full_name(self):
        return f"{self.first_name} {self.last_name}".strip() or self.email

    def get_short_name(self):
        return self.first_name or self.email

    @property
    def is_email_verified(self):
        return self.email_verified_at is not None


class LoginEvent(models.Model):
    """
    Minimal, security-focused login audit trail (Phase 03 spec sections
    35-37): not a full audit-log module (later phase), just enough to
    support future brute-force/anomaly monitoring and let a user
    eventually see "recent login activity".

    `email` is recorded even when no matching account exists — a failed
    attempt against an unknown address is itself a signal worth being
    able to see (e.g. someone probing for valid accounts). `user` is
    null in that case.
    """

    user = models.ForeignKey(
        "accounts.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="login_events",
    )
    email = models.EmailField(help_text="Normalized email as attempted, regardless of whether it matched an account.")
    success = models.BooleanField()
    reason = models.CharField(
        max_length=32,
        blank=True,
        help_text="Internal-only short code (e.g. 'bad_password', 'suspended'). Never surfaced in API responses.",
    )
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=255, blank=True)
    jti = models.CharField(
        max_length=64, blank=True, help_text="Refresh token JTI issued on success, for future session correlation."
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [
            models.Index(fields=["email", "created_at"]),
            models.Index(fields=["user", "created_at"]),
        ]

    def __str__(self):
        outcome = "success" if self.success else "failure"
        return f"{self.email} — {outcome} @ {self.created_at}"

"""Adding a shop, its owners, pausing it, and the record of who did what."""

import logging
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from apps.accounts.models import UserStatus
from apps.accounts.tokens import make_invite_token
from apps.branches.services import BranchService
from apps.businesses.services import BusinessProfileService
from apps.products.services import AttributeService, CategoryService
from apps.roles.models import STORE_OWNER_ROLE_CODE, Role, TenantMembershipRole
from apps.settings.services import update_tax_settings
from apps.tenants.models import MembershipRole, MembershipStatus, Tenant, TenantMembership, TenantStatus
from apps.tenants.services import TenantService
from apps.warehouses.services import WarehouseService

from .emails import send_owner_welcome
from .models import PlatformEvent

User = get_user_model()
logger = logging.getLogger("erpfornepal.platform")
Kind = PlatformEvent.Kind

ONE_VISIT = timedelta(minutes=30)


def record(kind, *, tenant, actor, note=""):
    return PlatformEvent.objects.create(kind=kind, tenant=tenant, actor=actor, note=note[:300], at=timezone.now())


def note_visit(*, tenant, user):
    """Called on every request a platform admin makes inside a shop. One line per half hour
    of work, and none for a shop they are a member of themselves."""

    def known():
        return PlatformEvent.objects.filter(tenant=tenant, actor=user, kind=Kind.OPENED, at__gt=timezone.now() - ONE_VISIT).exists()

    if known() or tenant.memberships.filter(user=user, status=MembershipStatus.ACTIVE).exists():
        return
    with transaction.atomic():
        # a page asks for several things at once: only the first is written down
        Tenant.objects.select_for_update().get(pk=tenant.pk)
        if not known():
            record(Kind.OPENED, tenant=tenant, actor=user)


def _person(*, email, first_name="", last_name="", phone=""):
    """The account of a future owner; without a password when it is new."""
    email = User.objects.normalize_email(email).lower()
    user = User.objects.filter(email=email).first()
    if user is None:
        return User.objects.create_user(email=email, password=None, first_name=first_name, last_name=last_name, phone=phone)
    if user.status != UserStatus.ACTIVE:
        raise ApplicationError("This person's account is switched off. Use another email address.")
    if user.has_usable_password() and not user.is_email_verified and not user.is_superuser:
        # anyone can register with somebody else's address: a shop is not given to an unproven one
        raise ApplicationError("Someone registered with this email but never confirmed it. Ask the owner to use Forgot password on the sign-in page once, then try again.")
    return user


def _make_owner(tenant, user):
    role = Role.objects.filter(tenant=None, code=STORE_OWNER_ROLE_CODE).first()
    if role is None:
        raise ApplicationError("The roles are not set up on this server yet. Run: python manage.py seed_rbac")
    member, _ = TenantMembership.objects.get_or_create(tenant=tenant, user=user)
    member.role, member.status = MembershipRole.OWNER, MembershipStatus.ACTIVE
    member.joined_at = member.joined_at or timezone.now()
    member.save()
    TenantMembershipRole.objects.get_or_create(membership=member, role=role)


def tell_owner(user, tenant):
    """False when the email could not be sent: the shop is there all the same, and it can be sent again."""
    try:
        send_owner_welcome(user, tenant.name, None if user.has_usable_password() else make_invite_token(user))
    except Exception:  # whatever the mail server or its settings came up with
        logger.exception("platform.owner_email_failed", extra={"tenant_id": str(tenant.public_id)})
        return False
    return True


@transaction.atomic
def add_shop(*, actor, name, city, owner):
    """A shop an owner can start working in at once: one location, the clothing categories, sizes and colours."""
    user = _person(**owner)
    tenant = TenantService.create_tenant(
        name=name, owner=user, email=owner["email"], phone=owner.get("phone", ""),
        country="NP", currency="NPR", timezone="Asia/Kathmandu",
    )  # fmt: skip
    _make_owner(tenant, user)
    business = BusinessProfileService.create_profile(tenant=tenant, city=city)
    branch = BranchService.create_branch(business=business, name="Main shop", make_default=True, city=city)
    WarehouseService.create_warehouse(business=business, name="Shop stock", branch=branch, make_default=True)
    update_tax_settings(tenant=tenant, business=business, actor=actor, fields={"prices_include_tax": True})
    CategoryService.seed_clothing_presets(tenant=tenant)
    AttributeService.seed_retail_presets(tenant=tenant)
    AttributeService.seed_clothing_specs(tenant=tenant)
    record(Kind.CREATED, tenant=tenant, actor=actor, note=f"Owner: {user.email}")
    return tenant, user


@transaction.atomic
def add_owner(*, tenant, actor, **owner):
    user = _person(**owner)
    already = tenant.memberships.filter(user=user, role=MembershipRole.OWNER, status=MembershipStatus.ACTIVE).exists()
    if already and user.has_usable_password():
        raise ApplicationError(f"{user.email} is already an owner and has a password. They can use Forgot password to get in.")
    _make_owner(tenant, user)
    record(Kind.INVITED if already else Kind.OWNER, tenant=tenant, actor=actor, note=user.email)
    return user


@transaction.atomic
def set_status(*, tenant, actor, status, note=""):
    """Paused: nobody but us gets in, and the website stops taking orders. Nothing is deleted."""
    tenant = Tenant.objects.select_for_update().get(pk=tenant.pk)
    if tenant.status == status:
        return tenant
    tenant.status = status
    tenant.save(update_fields=["status", "updated_at"])
    record(Kind.PAUSED if status == TenantStatus.SUSPENDED else Kind.ACTIVATED, tenant=tenant, actor=actor, note=note)
    return tenant

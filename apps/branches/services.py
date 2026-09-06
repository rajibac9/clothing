"""
Branch service layer — atomic default-branch switching and safe
deactivation live here, not in the view, so nothing else creating or
changing a branch can accidentally skip these rules.
"""

import logging

from django.db import transaction
from django.utils.text import slugify

from common.exceptions.exceptions import ApplicationError

from .models import Branch

logger = logging.getLogger("erpfornepal.branches")


def _resolve_branch_code(business, name, preferred_code=None):
    """
    A `preferred_code` explicitly supplied by the caller is used as-is
    and never silently altered — if it collides with an existing code in
    this business, that's a validation error, not something to paper
    over by generating a different code the caller didn't ask for.

    Checked explicitly here rather than left to full_clean(): Django's
    unique-validation at the Python level doesn't reliably cover
    expression-based UniqueConstraints (Lower("code") here), so without
    this check a real duplicate would only be caught by the database at
    INSERT time — an unhandled IntegrityError (500), not the clean 400 a
    duplicate code should produce. The DB constraint remains as the
    actual backstop (belt and suspenders — Phase 05 spec section 35).

    Only when NO code was supplied does this auto-derive one from `name`
    and dedupe it — that code is ours to invent, so making it unique
    silently is correct there.
    """
    if preferred_code:
        if Branch.objects.filter(business=business, code__iexact=preferred_code).exists():
            raise ApplicationError(f"A branch with code '{preferred_code}' already exists in this business.")
        return preferred_code

    base = slugify(name).replace("-", "").upper() or "BRANCH"
    candidate = base
    suffix = 2
    while Branch.objects.filter(business=business, code__iexact=candidate).exists():
        candidate = f"{base}{suffix}"
        suffix += 1
    return candidate


class BranchService:
    @staticmethod
    @transaction.atomic
    def create_branch(*, business, name, code=None, make_default=False, **fields):
        is_first_branch = not Branch.objects.filter(business=business).exists()

        branch = Branch(business=business, name=name, code=_resolve_branch_code(business, name, code), **fields)
        branch.full_clean(exclude=["business"])  # business is trusted, server-supplied — see views.py
        branch.save()

        if make_default or is_first_branch:
            BranchService.set_default_branch(business=business, branch=branch)

        logger.info("branches.branch_created", extra={"branch_id": branch.pk, "business_id": business.pk})
        return branch

    @staticmethod
    @transaction.atomic
    def update_branch(*, branch, **fields):
        for field, value in fields.items():
            setattr(branch, field, value)
        branch.full_clean(exclude=["business"])
        branch.save()
        logger.info("branches.branch_updated", extra={"branch_id": branch.pk})
        return branch

    @staticmethod
    @transaction.atomic
    def set_default_branch(*, business, branch):
        if branch.business_id != business.id:
            raise ApplicationError("This branch does not belong to the given business.")
        if not branch.is_active:
            raise ApplicationError("Cannot set an inactive branch as the default.")

        # Clear any existing default FIRST, in its own statement — the
        # partial unique constraint (is_default=True per business) is
        # checked per-statement, so clearing before setting never has two
        # rows simultaneously True even mid-transaction.
        Branch.objects.filter(business=business, is_default=True).exclude(pk=branch.pk).update(is_default=False)
        if not branch.is_default:
            branch.is_default = True
            branch.save(update_fields=["is_default", "updated_at"])
        logger.info("branches.default_branch_changed", extra={"branch_id": branch.pk, "business_id": business.pk})
        return branch

    @staticmethod
    @transaction.atomic
    def deactivate_branch(*, branch):
        """
        Soft-delete: never removes the row (future sales/inventory/
        employee records may reference it). Clearing `is_default` in the
        same update is what keeps the database from ever holding an
        inactive-but-still-default branch — there is deliberately no
        auto-promotion of another branch to default; that's a distinct,
        deliberate choice a human has to make.
        """
        branch.is_active = False
        branch.is_default = False
        branch.save(update_fields=["is_active", "is_default", "updated_at"])
        logger.info("branches.branch_deactivated", extra={"branch_id": branch.pk})
        return branch

"""
User linking (Phase 18 spec section 10) — the ONLY two places
`Employee.user` ever changes. Never auto-creates or auto-deletes a
`User`; unlinking/terminating an employee never touches the User
account, `TenantMembership`, or any RBAC role assignment — those stay
entirely governed by `apps.accounts`/`apps.roles`, exactly as before
this app existed.
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from apps.tenants.models import MembershipStatus, TenantMembership

from ..models import Employee

logger = logging.getLogger("erpfornepal.employees")


@transaction.atomic
def link_employee_user(*, employee, user, tenant):
    is_member = TenantMembership.objects.filter(user=user, tenant=tenant, status=MembershipStatus.ACTIVE).exists()
    if not is_member:
        raise ApplicationError("This user is not an active member of the current tenant.")
    if Employee.objects.filter(business=employee.business, user=user).exclude(pk=employee.pk).exists():
        raise ApplicationError("This user is already linked to another employee in this business.")

    employee.user = user
    employee.full_clean(exclude=["business", "employee_number"])
    employee.save(update_fields=["user", "updated_at"])
    logger.info("employees.user_linked", extra={"employee_id": employee.pk, "user_id": user.pk})
    return employee


@transaction.atomic
def unlink_employee_user(*, employee):
    employee.user = None
    employee.save(update_fields=["user", "updated_at"])
    logger.info("employees.user_unlinked", extra={"employee_id": employee.pk})
    return employee

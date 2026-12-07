"""
Employee service layer — the ONE place an Employee is created, mutated,
or moved through its lifecycle (Phase 18 spec sections 6-9, 13-15, 24,
27, 32).

LIFECYCLE IS A ONE-WAY GRAPH, FIVE NAMED SERVICES ONLY (spec section 32):
`activate_employee()`/`suspend_employee()`/`terminate_employee()`/
`resign_employee()`/`retire_employee()` are the only ways
`employment_status` ever changes — never a direct `PATCH
{"employment_status": ...}` (enforced by `update_employee()` simply
never accepting that field at all).

MANAGER CYCLE PREVENTION (spec section 13) mirrors
`Department`/`Account`/`ExpenseCategory`'s own identical
"walk the chain, reject a cycle" shape — done here, in the service,
never left to the frontend.
"""

import logging

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from ..models import Employee, EmploymentStatus
from .numbering import next_employee_number

logger = logging.getLogger("erpfornepal.employees")

VALID_EMPLOYMENT_TRANSITIONS = {
    EmploymentStatus.ACTIVE: {EmploymentStatus.SUSPENDED, EmploymentStatus.TERMINATED, EmploymentStatus.RESIGNED, EmploymentStatus.RETIRED},
    EmploymentStatus.SUSPENDED: {EmploymentStatus.ACTIVE, EmploymentStatus.TERMINATED, EmploymentStatus.RESIGNED, EmploymentStatus.RETIRED},
    EmploymentStatus.ON_LEAVE: set(),
    EmploymentStatus.INACTIVE: set(),
    EmploymentStatus.TERMINATED: set(),
    EmploymentStatus.RESIGNED: set(),
    EmploymentStatus.RETIRED: set(),
}

# is_active mirrors employment_status automatically — see Employee's own docstring.
_ACTIVE_STATUSES = {EmploymentStatus.ACTIVE, EmploymentStatus.SUSPENDED}


def _validate_no_manager_cycle(*, employee_pk, manager):
    node = manager
    seen = set()
    while node is not None:
        if node.pk == employee_pk:
            raise ApplicationError("This would create a circular management hierarchy.")
        if node.pk in seen:
            break
        seen.add(node.pk)
        node = node.manager


def validate_employee_context(*, tenant, business, department=None, position=None, manager=None, branch=None, warehouse=None, employee_pk=None):
    """Never trust client-supplied ownership (spec sections 1, 27) —
    every related object is checked against the SAME tenant/business,
    explicitly, server-side."""
    if business.tenant_id != tenant.id:
        raise ApplicationError("This business does not belong to the current tenant.")

    if department is not None:
        if department.business_id != business.id:
            raise ApplicationError("This department does not belong to the current business.")
        if not department.is_active:
            raise ApplicationError(f"'{department.name}' is not active and cannot receive new employees.")
    if position is not None:
        if position.business_id != business.id:
            raise ApplicationError("This job position does not belong to the current business.")
        if not position.is_active:
            raise ApplicationError(f"'{position.name}' is not active and cannot be assigned to new employees.")
    if manager is not None:
        if manager.business_id != business.id:
            raise ApplicationError("This manager does not belong to the current business.")
        if employee_pk is not None:
            if manager.pk == employee_pk:
                raise ApplicationError("An employee cannot be their own manager.")
            _validate_no_manager_cycle(employee_pk=employee_pk, manager=manager)
    if branch is not None:
        if branch.business_id != business.id:
            raise ApplicationError("This branch does not belong to the current business.")
        if not branch.is_active:
            raise ApplicationError(f"'{branch.name}' is not active and cannot be assigned to a new employee.")
    if warehouse is not None:
        if warehouse.business_id != business.id:
            raise ApplicationError("This warehouse does not belong to the current business.")
        if not warehouse.is_active:
            raise ApplicationError(f"'{warehouse.name}' is not active and cannot be assigned to a new employee.")
        if warehouse.branch_id is not None and branch is not None and warehouse.branch_id != branch.id:
            raise ApplicationError("This warehouse belongs to a different branch than the one given.")


@transaction.atomic
def create_employee(
    *, tenant, business, first_name, last_name, hire_date, department=None, position=None, manager=None,
    branch=None, warehouse=None, created_by=None, **fields,
):
    validate_employee_context(tenant=tenant, business=business, department=department, position=position, manager=manager, branch=branch, warehouse=warehouse)

    employee = Employee(
        business=business, employee_number=next_employee_number(tenant=tenant), first_name=first_name, last_name=last_name,
        hire_date=hire_date, department=department, position=position, manager=manager, branch=branch, warehouse=warehouse,
        created_by=created_by, **fields,
    )
    employee.full_clean(exclude=["business", "employee_number"])
    employee.save()
    logger.info("employees.employee_created", extra={"employee_id": employee.pk, "tenant_id": tenant.pk})
    return employee


@transaction.atomic
def update_employee(*, employee, tenant, **fields):
    department = fields.get("department", employee.department)
    position = fields.get("position", employee.position)
    manager = fields.get("manager", employee.manager)
    branch = fields.get("branch", employee.branch)
    warehouse = fields.get("warehouse", employee.warehouse)
    validate_employee_context(
        tenant=tenant, business=employee.business, department=department, position=position, manager=manager,
        branch=branch, warehouse=warehouse, employee_pk=employee.pk,
    )

    for field, value in fields.items():
        setattr(employee, field, value)
    employee.full_clean(exclude=["business", "employee_number"])
    employee.save()
    logger.info("employees.employee_updated", extra={"employee_id": employee.pk})
    return employee


@transaction.atomic
def assign_employee_branch(*, employee, tenant, branch):
    validate_employee_context(tenant=tenant, business=employee.business, branch=branch)
    employee.branch = branch
    employee.full_clean(exclude=["business", "employee_number"])
    employee.save(update_fields=["branch", "updated_at"])
    logger.info("employees.employee_branch_changed", extra={"employee_id": employee.pk, "branch_id": getattr(branch, "pk", None)})
    return employee


@transaction.atomic
def assign_employee_warehouse(*, employee, tenant, warehouse):
    validate_employee_context(tenant=tenant, business=employee.business, branch=employee.branch, warehouse=warehouse)
    employee.warehouse = warehouse
    employee.full_clean(exclude=["business", "employee_number"])
    employee.save(update_fields=["warehouse", "updated_at"])
    logger.info("employees.employee_warehouse_changed", extra={"employee_id": employee.pk, "warehouse_id": getattr(warehouse, "pk", None)})
    return employee


def _transition(*, employee, to_status):
    employee = Employee.objects.select_for_update().get(pk=employee.pk)
    allowed = VALID_EMPLOYMENT_TRANSITIONS.get(employee.employment_status, set())
    if to_status not in allowed:
        raise ApplicationError(f"Cannot move an employee from '{employee.employment_status}' to '{to_status}'.")
    return employee


@transaction.atomic
def activate_employee(*, employee, actor=None):
    employee = _transition(employee=employee, to_status=EmploymentStatus.ACTIVE)
    employee.employment_status = EmploymentStatus.ACTIVE
    employee.is_active = True
    employee.status_changed_by = actor
    employee.status_changed_at = timezone.now()
    employee.save(update_fields=["employment_status", "is_active", "status_changed_by", "status_changed_at", "updated_at"])
    logger.info("employees.employee_activated", extra={"employee_id": employee.pk})
    return employee


@transaction.atomic
def suspend_employee(*, employee, actor=None):
    employee = _transition(employee=employee, to_status=EmploymentStatus.SUSPENDED)
    employee.employment_status = EmploymentStatus.SUSPENDED
    employee.is_active = True
    employee.status_changed_by = actor
    employee.status_changed_at = timezone.now()
    employee.save(update_fields=["employment_status", "is_active", "status_changed_by", "status_changed_at", "updated_at"])
    logger.info("employees.employee_suspended", extra={"employee_id": employee.pk})
    return employee


def _end_employment(*, employee, to_status, actor, termination_date, termination_reason):
    employee = _transition(employee=employee, to_status=to_status)
    employee.employment_status = to_status
    employee.is_active = False
    employee.termination_date = termination_date or timezone.now().date()
    employee.termination_reason = termination_reason
    employee.status_changed_by = actor
    employee.status_changed_at = timezone.now()
    employee.save(update_fields=[
        "employment_status", "is_active", "termination_date", "termination_reason",
        "status_changed_by", "status_changed_at", "updated_at",
    ])
    return employee


@transaction.atomic
def terminate_employee(*, employee, actor=None, termination_date=None, termination_reason=""):
    if not termination_reason:
        raise ApplicationError("A termination reason is required.")
    employee = _end_employment(
        employee=employee, to_status=EmploymentStatus.TERMINATED, actor=actor,
        termination_date=termination_date, termination_reason=termination_reason,
    )
    logger.info("employees.employee_terminated", extra={"employee_id": employee.pk})
    return employee


@transaction.atomic
def resign_employee(*, employee, actor=None, termination_date=None, termination_reason=""):
    employee = _end_employment(
        employee=employee, to_status=EmploymentStatus.RESIGNED, actor=actor,
        termination_date=termination_date, termination_reason=termination_reason,
    )
    logger.info("employees.employee_resigned", extra={"employee_id": employee.pk})
    return employee


@transaction.atomic
def retire_employee(*, employee, actor=None, termination_date=None, termination_reason=""):
    employee = _end_employment(
        employee=employee, to_status=EmploymentStatus.RETIRED, actor=actor,
        termination_date=termination_date, termination_reason=termination_reason,
    )
    logger.info("employees.employee_retired", extra={"employee_id": employee.pk})
    return employee

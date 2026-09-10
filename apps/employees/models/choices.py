from django.db import models


class Gender(models.TextChoices):
    MALE = "male", "Male"
    FEMALE = "female", "Female"
    OTHER = "other", "Other"
    UNSPECIFIED = "unspecified", "Prefer not to say"


class EmploymentType(models.TextChoices):
    FULL_TIME = "full_time", "Full-Time"
    PART_TIME = "part_time", "Part-Time"
    CONTRACT = "contract", "Contract"
    TEMPORARY = "temporary", "Temporary"
    INTERN = "intern", "Intern"
    CASUAL = "casual", "Casual"
    OTHER = "other", "Other"


class EmploymentStatus(models.TextChoices):
    """
    Phase 18 spec section 32's own suggested lifecycle, a strictly
    linear one-way graph with no resubmission edge (unlike Phase 16's
    `ExpenseStatus`) — every transition below goes through a named
    service (`activate_employee()`/`suspend_employee()`/
    `terminate_employee()`/`resign_employee()`/`retire_employee()`),
    never a direct `PATCH {"employment_status": ...}` (spec's own
    explicit warning).

    `ON_LEAVE` and `INACTIVE` are defined for schema completeness but
    deliberately UNREACHABLE via any service in this phase — the same
    "defined but unreachable" pattern this project has used repeatedly
    (`PaymentStatus.OVERPAID`, `TransferStatus.IN_TRANSIT`, ...) — spec
    section 9/24 names exactly five lifecycle services, and inventing a
    sixth/seventh transition path not asked for would be scope creep a
    future HR phase can add cleanly later.
    """

    ACTIVE = "active", "Active"
    ON_LEAVE = "on_leave", "On Leave"
    SUSPENDED = "suspended", "Suspended"
    TERMINATED = "terminated", "Terminated"
    RESIGNED = "resigned", "Resigned"
    RETIRED = "retired", "Retired"
    INACTIVE = "inactive", "Inactive"

    @classmethod
    def terminal_statuses(cls):
        return {cls.TERMINATED, cls.RESIGNED, cls.RETIRED}


class EmployeeAddressType(models.TextChoices):
    HOME = "home", "Home"
    WORK = "work", "Work"
    OTHER = "other", "Other"


class EmployeeDocumentType(models.TextChoices):
    CONTRACT = "contract", "Contract"
    IDENTIFICATION = "identification", "Identification"
    CERTIFICATE = "certificate", "Certificate"
    LICENSE = "license", "License"
    TRAINING = "training", "Training"
    OTHER = "other", "Other"

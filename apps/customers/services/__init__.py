from .addresses import (
    activate_customer_address,
    add_customer_address,
    deactivate_customer_address,
    set_primary_address,
    update_customer_address,
)
from .customers import (
    activate_customer,
    archive_customer,
    create_customer,
    deactivate_customer,
    suspend_customer,
    update_customer,
)
from .duplicate_detection import find_possible_duplicate_customers
from .groups import activate_customer_group, create_customer_group, deactivate_customer_group, update_customer_group

__all__ = [
    "activate_customer_address",
    "add_customer_address",
    "deactivate_customer_address",
    "set_primary_address",
    "update_customer_address",
    "activate_customer",
    "archive_customer",
    "create_customer",
    "deactivate_customer",
    "suspend_customer",
    "update_customer",
    "find_possible_duplicate_customers",
    "activate_customer_group",
    "create_customer_group",
    "deactivate_customer_group",
    "update_customer_group",
]

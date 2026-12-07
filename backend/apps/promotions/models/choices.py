"""
Phase 19 choice enums. See `Promotion`'s own module docstring for the
central architectural decision these enums support: `status` stores only
the four ADMIN-CONTROLLED lifecycle values a service ever writes
(DRAFT/ACTIVE/PAUSED/ARCHIVED); SCHEDULED and EXPIRED are real enum
members (so `computed_status` can return them, and so the DB column can
technically hold them for forward-compatibility) but are NEVER written
by any service — they only ever come back from `Promotion.computed_status`,
derived live from `start_at`/`end_at` at read time. This is the same
"defined but unreachable" pattern used throughout this project
(`EmploymentStatus.ON_LEAVE`, `PaymentStatus.OVERPAID`, ...), applied for
the first time to a value that's reachable as a COMPUTED read rather than
simply never reached at all.
"""

from django.db import models


class PromotionType(models.TextChoices):
    PERCENTAGE_DISCOUNT = "percentage_discount", "Percentage Discount"
    FIXED_AMOUNT_DISCOUNT = "fixed_amount_discount", "Fixed Amount Discount"
    # Spec section 7's own "optional clean foundation" — the enum values
    # exist for forward-compatibility and so a future phase's migration
    # doesn't need to alter this column, but `services/promotions.py:
    # create_promotion()` refuses both today (spec section 7: "For Phase
    # 19, prioritize percentage and fixed discount. These must work
    # reliably" — free shipping/BOGO logic is explicitly called out as
    # something to build only "if it can be implemented cleanly", and
    # neither can be, safely, in the time this phase has).
    FREE_SHIPPING = "free_shipping", "Free Shipping"
    BUY_X_GET_Y = "buy_x_get_y", "Buy X Get Y"

    @classmethod
    def implemented_types(cls):
        return {cls.PERCENTAGE_DISCOUNT, cls.FIXED_AMOUNT_DISCOUNT}


class PromotionStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    SCHEDULED = "scheduled", "Scheduled"  # computed-only, see module docstring
    ACTIVE = "active", "Active"
    PAUSED = "paused", "Paused"
    EXPIRED = "expired", "Expired"  # computed-only, see module docstring
    ARCHIVED = "archived", "Archived"

    @classmethod
    def stored_statuses(cls):
        """The only values any service ever writes into the `status`
        column — see module docstring."""
        return {cls.DRAFT, cls.ACTIVE, cls.PAUSED, cls.ARCHIVED}


class StackingPolicy(models.TextChoices):
    STACKABLE = "stackable", "Stackable"
    EXCLUSIVE = "exclusive", "Exclusive"


class ApplicationLevel(models.TextChoices):
    LINE_LEVEL = "line_level", "Line Level"
    ORDER_LEVEL = "order_level", "Order Level"


class TargetScope(models.TextChoices):
    ALL_PRODUCTS = "all_products", "All Products"
    SPECIFIC_PRODUCTS = "specific_products", "Specific Products"
    SPECIFIC_VARIANTS = "specific_variants", "Specific Variants"
    SPECIFIC_CATEGORIES = "specific_categories", "Specific Categories"
    SPECIFIC_BRANDS = "specific_brands", "Specific Brands"


class CustomerScope(models.TextChoices):
    ALL_CUSTOMERS = "all_customers", "All Customers"
    SPECIFIC_CUSTOMERS = "specific_customers", "Specific Customers"
    CUSTOMER_GROUP = "customer_group", "Customer Group"


class BranchScope(models.TextChoices):
    ALL_BRANCHES = "all_branches", "All Branches"
    SPECIFIC_BRANCHES = "specific_branches", "Specific Branches"


class ChannelScope(models.TextChoices):
    ALL = "all", "All Channels"
    POS = "pos", "POS"
    SALES = "sales", "Sales"
    # Defined-but-unreachable (spec section 34/48): no e-commerce channel
    # exists yet, so a SalesOrder is never evaluated against this value —
    # it exists purely so a future e-commerce phase's promotions can be
    # scoped without a migration.
    ECOMMERCE = "ecommerce", "E-commerce"

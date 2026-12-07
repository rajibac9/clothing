from django.db import models


class ProductStatus(models.TextChoices):
    """
    A single lifecycle field is deliberately the ONLY status concept on
    Product — no separate `is_active` boolean alongside it (unlike
    Branch/Warehouse, which only ever had two meaningful states).
    DRAFT/ACTIVE/INACTIVE/ARCHIVED already fully describes "is this
    visible/usable right now"; a second, independently-settable boolean
    would just be one more thing that could disagree with it.
    """

    DRAFT = "draft", "Draft"
    ACTIVE = "active", "Active"
    INACTIVE = "inactive", "Inactive"
    ARCHIVED = "archived", "Archived"

    @classmethod
    def sellable_statuses(cls):
        return (cls.ACTIVE,)


class ProductType(models.TextChoices):
    PHYSICAL = "physical", "Physical"
    SERVICE = "service", "Service"
    DIGITAL = "digital", "Digital"

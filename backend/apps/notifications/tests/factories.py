from apps.inventory.tests.factories import make_tenant_with_warehouse  # noqa: F401
from apps.products.tests.factories import make_product  # noqa: F401
from apps.roles.tests.factories import add_member, assign_role_obj, make_superuser, make_user  # noqa: F401
from apps.warehouses.tests.factories import make_tenant_with_owner_and_business  # noqa: F401

from apps.notifications.models import NotificationSettings, NotificationTypePreference


def make_tenant_with_business():
    return make_tenant_with_owner_and_business()


def make_notification_settings(tenant, user, **fields):
    settings_row, _ = NotificationSettings.objects.get_or_create(tenant=tenant, user=user, defaults=fields)
    return settings_row


def make_type_preference(tenant, user, notification_type, **fields):
    pref, _ = NotificationTypePreference.objects.get_or_create(
        tenant=tenant, user=user, notification_type=notification_type, defaults=fields
    )
    return pref

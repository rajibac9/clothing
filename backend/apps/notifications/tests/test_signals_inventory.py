"""
Inventory alert wiring — spec sections 9-13, 89. Exercises the REAL
`apps.inventory.services.stock` functions (never a hand-crafted
`InventoryBalance.save()`) so this test would catch a regression if a
future change to that service ever stopped passing
`update_fields=["on_hand_quantity", ...]`.
"""

from decimal import Decimal

from django.test import TestCase

from apps.inventory.services.stock import adjust_stock, create_opening_stock
from apps.inventory.tests.factories import make_tenant_with_warehouse
from apps.notifications.choices import NotificationStatus, NotificationType
from apps.notifications.models import Notification
from apps.products.tests.factories import make_product
from apps.roles.tests.factories import add_member, make_user


class InventoryAlertTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.manager = make_user("inv_signal_mgr")
        add_member(self.tenant, self.manager, role_codes=["INVENTORY_MANAGER"])
        self.product = make_product(self.tenant, selling_price=Decimal("100"))

    def _balance(self):
        from apps.inventory.models import InventoryBalance, InventoryItem

        item = InventoryItem.objects.get(product=self.product, variant__isnull=True)
        return InventoryBalance.objects.get(warehouse=self.warehouse, item=item)

    def test_low_stock_alert_created_when_crossing_reorder_level(self):
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("10"), performed_by=self.owner)
        balance = self._balance()
        balance.reorder_level = Decimal("5")
        balance.save(update_fields=["reorder_level"])

        adjust_stock(warehouse=self.warehouse, direction="out", quantity=Decimal("6"), reason="test", product=self.product, performed_by=self.owner)

        self.assertTrue(
            Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.LOW_STOCK, status=NotificationStatus.ACTIVE).exists()
        )

    def test_dashboard_refresh_never_creates_a_duplicate_alert(self):
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("3"), performed_by=self.owner)
        balance = self._balance()
        balance.reorder_level = Decimal("5")
        balance.save(update_fields=["reorder_level"])  # already below reorder level after opening stock alone

        adjust_stock(warehouse=self.warehouse, direction="in", quantity=Decimal("0.0001"), reason="noop-ish", product=self.product, performed_by=self.owner)
        adjust_stock(warehouse=self.warehouse, direction="out", quantity=Decimal("0.0001"), reason="noop-ish-2", product=self.product, performed_by=self.owner)

        self.assertEqual(
            Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.LOW_STOCK).count(), 1
        )

    def test_out_of_stock_alert_and_resolution_on_replenishment(self):
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("5"), performed_by=self.owner)
        adjust_stock(warehouse=self.warehouse, direction="out", quantity=Decimal("5"), reason="sold out", product=self.product, performed_by=self.owner)

        self.assertTrue(
            Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.OUT_OF_STOCK, status=NotificationStatus.ACTIVE).exists()
        )

        adjust_stock(warehouse=self.warehouse, direction="in", quantity=Decimal("20"), reason="restocked", product=self.product, performed_by=self.owner)

        oos = Notification.objects.get(recipient=self.manager, notification_type=NotificationType.OUT_OF_STOCK)
        self.assertEqual(oos.status, NotificationStatus.RESOLVED)
        self.assertFalse(
            Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.LOW_STOCK, status=NotificationStatus.ACTIVE).exists()
        )

    def test_recovering_from_out_of_stock_to_merely_low_stock(self):
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("5"), performed_by=self.owner)
        balance = self._balance()
        balance.reorder_level = Decimal("10")
        balance.save(update_fields=["reorder_level"])

        adjust_stock(warehouse=self.warehouse, direction="out", quantity=Decimal("5"), reason="sold out", product=self.product, performed_by=self.owner)
        self.assertTrue(
            Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.OUT_OF_STOCK, status=NotificationStatus.ACTIVE).exists()
        )

        adjust_stock(warehouse=self.warehouse, direction="in", quantity=Decimal("3"), reason="partial restock", product=self.product, performed_by=self.owner)

        oos = Notification.objects.get(recipient=self.manager, notification_type=NotificationType.OUT_OF_STOCK)
        self.assertEqual(oos.status, NotificationStatus.RESOLVED)
        self.assertTrue(
            Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.LOW_STOCK, status=NotificationStatus.ACTIVE).exists()
        )

    def test_new_alert_created_after_a_prior_one_was_resolved(self):
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("20"), performed_by=self.owner)
        balance = self._balance()
        balance.reorder_level = Decimal("5")
        balance.save(update_fields=["reorder_level"])

        adjust_stock(warehouse=self.warehouse, direction="out", quantity=Decimal("16"), reason="low", product=self.product, performed_by=self.owner)
        adjust_stock(warehouse=self.warehouse, direction="in", quantity=Decimal("20"), reason="restocked", product=self.product, performed_by=self.owner)
        adjust_stock(warehouse=self.warehouse, direction="out", quantity=Decimal("20"), reason="low again", product=self.product, performed_by=self.owner)

        alerts = Notification.objects.filter(recipient=self.manager, notification_type=NotificationType.LOW_STOCK)
        self.assertEqual(alerts.count(), 2)
        self.assertEqual(alerts.filter(status=NotificationStatus.RESOLVED).count(), 1)
        self.assertEqual(alerts.filter(status=NotificationStatus.ACTIVE).count(), 1)

    def test_cashier_not_notified_of_low_stock(self):
        cashier = make_user("cashier_no_stock_alert")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("2"), performed_by=self.owner)
        balance = self._balance()
        balance.reorder_level = Decimal("5")
        balance.save(update_fields=["reorder_level"])
        adjust_stock(warehouse=self.warehouse, direction="out", quantity=Decimal("1"), reason="test", product=self.product, performed_by=self.owner)
        self.assertFalse(Notification.objects.filter(recipient=cashier).exists())

"""
Concurrent usage-limit enforcement (Phase 19 spec section 30) — a
TransactionTestCase (not TestCase) so real, separate DB transactions
actually run concurrently, mirroring every other concurrency suite in
this project.
"""

import threading
from decimal import Decimal

from django.db import connection
from django.test import TransactionTestCase

from apps.inventory.services import create_opening_stock
from apps.promotions.models import Promotion, PromotionUsage
from apps.promotions.services import activate_promotion
from apps.sales.services import add_sales_order_line, confirm_sales_order, create_sales_order

from .factories import make_product, make_promotion, make_tenant_with_business


class UsageLimitConcurrencyTests(TransactionTestCase):
    def setUp(self):
        from apps.warehouses.tests.factories import make_warehouse

        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.warehouse = make_warehouse(self.business)
        self.product = make_product(self.tenant, selling_price=Decimal("100"), status="active")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("1000"))
        self.promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"), usage_limit=1)
        activate_promotion(promotion=self.promo, actor=self.owner)

    def test_two_concurrent_checkouts_never_both_consume_a_usage_limit_of_one(self):
        results = []

        def _checkout():
            try:
                so = create_sales_order(tenant=self.tenant, warehouse=self.warehouse, currency="NPR")
                add_sales_order_line(sales_order=so, product=self.product, quantity=Decimal("1"))
                so = confirm_sales_order(sales_order=so, confirmed_by=self.owner)
                so.refresh_from_db()
                results.append(so.pk)
            finally:
                connection.close()

        thread_a = threading.Thread(target=_checkout)
        thread_b = threading.Thread(target=_checkout)
        thread_a.start()
        thread_b.start()
        thread_a.join()
        thread_b.join()

        self.assertEqual(len(results), 2)  # both orders succeed (as orders)...
        promo = Promotion.objects.get(pk=self.promo.pk)
        self.assertEqual(promo.usage_count, 1)  # ...but the discount/usage was granted exactly once.
        self.assertEqual(PromotionUsage.objects.filter(promotion=promo).count(), 1)

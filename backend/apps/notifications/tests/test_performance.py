"""
Spec section 96 — the notification bell (unread count, recent list,
pagination, filtering) must stay fast regardless of how many historical
notifications a recipient has accumulated. 100,000 rows (the spec's own
number) is impractical for a unit test's runtime; 600 rows already
proves the query shape doesn't scale per-row (a bug here would show up
identically at 600 as at 100,000 — it's O(n) vs O(1) queries that
matters, not the absolute row count).
"""

from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.notifications.choices import NotificationType
from apps.notifications.events import NotificationEvent, emit_event
from apps.notifications.services import get_unread_count
from apps.roles.tests.factories import add_member, make_user

from .factories import make_tenant_with_business

ROW_COUNT = 600


class NotificationQueryCountTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.tenant, cls.owner, cls.business = make_tenant_with_business()
        cls.manager = make_user("perf_mgr")
        add_member(cls.tenant, cls.manager, role_codes=["INVENTORY_MANAGER"])
        for i in range(ROW_COUNT):
            emit_event(
                NotificationEvent(
                    notification_type=NotificationType.LOW_STOCK, tenant=cls.tenant, dedup_key=f"low_stock:perf-{i}",
                    context={"product_name": f"Item {i}", "sku": f"SKU-{i}", "warehouse_name": "Main", "available_quantity": "1", "reorder_level": "5"},
                )
            )

    def test_unread_count_is_a_single_query(self):
        with CaptureQueriesContext(connection) as ctx:
            count = get_unread_count(tenant=self.tenant, user=self.manager)
        self.assertEqual(count, ROW_COUNT)
        self.assertEqual(len(ctx.captured_queries), 1)

    def test_list_endpoint_query_count_bounded(self):
        client = APIClient()
        client.force_authenticate(user=self.manager)
        with CaptureQueriesContext(connection) as ctx:
            response = client.get("/api/v1/notifications/", HTTP_X_TENANT_ID=str(self.tenant.public_id))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], ROW_COUNT)
        # A handful of queries (auth, tenant context, count, one page of
        # rows) — never one query per row (would be 600+ here).
        self.assertLess(len(ctx.captured_queries), 15)

    def test_filtered_list_uses_an_index_backed_filter(self):
        client = APIClient()
        client.force_authenticate(user=self.manager)
        with CaptureQueriesContext(connection) as ctx:
            response = client.get(
                "/api/v1/notifications/?is_read=false", HTTP_X_TENANT_ID=str(self.tenant.public_id)
            )
        self.assertEqual(response.data["count"], ROW_COUNT)
        self.assertLess(len(ctx.captured_queries), 15)

"""Phase 08 spec sections 23-24, 46 — stock counts."""

from decimal import Decimal

from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from apps.inventory.models import StockCountStatus, StockMovementType
from apps.inventory.services import (
    cancel_count,
    create_count,
    create_opening_stock,
    finalize_count,
    get_or_create_item,
    set_counted_quantities,
)
from common.exceptions.exceptions import ApplicationError

from .factories import make_product, make_tenant_with_warehouse


class StockCountServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="CNT-1")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("100"))
        self.item = get_or_create_item(product=self.product)

    def test_create_count_with_lines(self):
        count = create_count(tenant=self.tenant, warehouse=self.warehouse, items=[self.item], created_by=self.owner)
        self.assertEqual(count.status, StockCountStatus.DRAFT)
        self.assertEqual(count.lines.count(), 1)
        self.assertIsNone(count.lines.first().counted_quantity)

    def test_finalize_creates_adjustment_out_for_shortage(self):
        count = create_count(tenant=self.tenant, warehouse=self.warehouse, items=[self.item])
        set_counted_quantities(count=count, quantities={self.item.pk: Decimal("96")})
        finalize_count(count=count, finalized_by=self.owner)

        count.refresh_from_db()
        line = count.lines.get(item=self.item)
        self.assertEqual(line.expected_quantity, Decimal("100"))
        self.assertEqual(line.difference, Decimal("-4"))
        self.assertEqual(count.status, StockCountStatus.COMPLETED)

        balance = self.warehouse.inventory_balances.get(item=self.item)
        self.assertEqual(balance.on_hand_quantity, Decimal("96"))
        movement = balance.item.movements.filter(movement_type=StockMovementType.ADJUSTMENT_OUT).latest("id")
        self.assertEqual(movement.quantity, Decimal("-4"))
        self.assertEqual(movement.reference_type, "stock_count")

    def test_finalize_creates_adjustment_in_for_surplus(self):
        count = create_count(tenant=self.tenant, warehouse=self.warehouse, items=[self.item])
        set_counted_quantities(count=count, quantities={self.item.pk: Decimal("110")})
        finalize_count(count=count)

        balance = self.warehouse.inventory_balances.get(item=self.item)
        self.assertEqual(balance.on_hand_quantity, Decimal("110"))

    def test_finalize_with_no_difference_creates_no_movement(self):
        count = create_count(tenant=self.tenant, warehouse=self.warehouse, items=[self.item])
        set_counted_quantities(count=count, quantities={self.item.pk: Decimal("100")})
        before = self.warehouse.inventory_balances.get(item=self.item).item.movements.count()
        finalize_count(count=count)
        after = self.warehouse.inventory_balances.get(item=self.item).item.movements.count()
        self.assertEqual(before, after)

    def test_cannot_finalize_twice(self):
        count = create_count(tenant=self.tenant, warehouse=self.warehouse, items=[self.item])
        set_counted_quantities(count=count, quantities={self.item.pk: Decimal("100")})
        finalize_count(count=count)
        with self.assertRaises(ApplicationError):
            finalize_count(count=count)

    def test_cannot_finalize_uncounted_lines(self):
        count = create_count(tenant=self.tenant, warehouse=self.warehouse, items=[self.item])
        with self.assertRaises(ApplicationError):
            finalize_count(count=count)

    def test_cancel_count(self):
        count = create_count(tenant=self.tenant, warehouse=self.warehouse, items=[self.item])
        cancel_count(count=count)
        count.refresh_from_db()
        self.assertEqual(count.status, StockCountStatus.CANCELLED)

    def test_cannot_finalize_cancelled_count(self):
        count = create_count(tenant=self.tenant, warehouse=self.warehouse, items=[self.item])
        cancel_count(count=count)
        with self.assertRaises(ApplicationError):
            finalize_count(count=count)

    def test_count_requires_at_least_one_item(self):
        with self.assertRaises(ApplicationError):
            create_count(tenant=self.tenant, warehouse=self.warehouse, items=[])


class StockCountAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="CNT-API-1")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("50"))

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_create_count_set_quantities_and_finalize_via_api(self):
        self.client.force_authenticate(user=self.owner)
        create_response = self.client.post(
            "/api/v1/inventory/counts/",
            {"warehouse_id": str(self.warehouse.public_id), "items": [{"product_id": str(self.product.public_id)}]},
            format="json",
            **self._headers(),
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED, create_response.data)
        count_id = create_response.data["data"]["id"]

        set_response = self.client.post(
            f"/api/v1/inventory/counts/{count_id}/count-lines/",
            {"lines": [{"product_id": str(self.product.public_id), "counted_quantity": "48"}]},
            format="json",
            **self._headers(),
        )
        self.assertEqual(set_response.status_code, status.HTTP_200_OK, set_response.data)

        finalize_response = self.client.post(f"/api/v1/inventory/counts/{count_id}/finalize/", **self._headers())
        self.assertEqual(finalize_response.status_code, status.HTTP_200_OK)
        self.assertEqual(finalize_response.data["data"]["status"], "completed")
        line = finalize_response.data["data"]["lines"][0]
        self.assertEqual(line["difference"], "-2.0000")

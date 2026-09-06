"""Phase 08 spec sections 20-22, 46 — stock reservations."""

from decimal import Decimal

from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from apps.inventory.models import ReservationStatus
from apps.inventory.services import create_opening_stock, release_reservation, reserve_stock
from common.exceptions.exceptions import ApplicationError

from .factories import make_product, make_tenant_with_warehouse


class StockReservationServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="RSV-1")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("100"))

    def test_reservation_reduces_available_not_on_hand(self):
        reservation = reserve_stock(tenant=self.tenant, warehouse=self.warehouse, product=self.product, quantity=Decimal("40"))
        balance = self.warehouse.inventory_balances.get(item=reservation.item)
        self.assertEqual(balance.on_hand_quantity, Decimal("100"))
        self.assertEqual(balance.reserved_quantity, Decimal("40"))
        self.assertEqual(balance.available_quantity, Decimal("60"))
        self.assertEqual(reservation.status, ReservationStatus.ACTIVE)

    def test_insufficient_available_stock_rejected(self):
        reserve_stock(tenant=self.tenant, warehouse=self.warehouse, product=self.product, quantity=Decimal("80"))
        with self.assertRaises(ApplicationError):
            reserve_stock(tenant=self.tenant, warehouse=self.warehouse, product=self.product, quantity=Decimal("30"))

    def test_release_restores_available_quantity(self):
        reservation = reserve_stock(tenant=self.tenant, warehouse=self.warehouse, product=self.product, quantity=Decimal("40"))
        release_reservation(reservation=reservation)
        reservation.refresh_from_db()
        balance = self.warehouse.inventory_balances.get(item=reservation.item)
        self.assertEqual(reservation.status, ReservationStatus.RELEASED)
        self.assertEqual(balance.reserved_quantity, Decimal("0"))
        self.assertEqual(balance.available_quantity, Decimal("100"))

    def test_cannot_release_twice(self):
        reservation = reserve_stock(tenant=self.tenant, warehouse=self.warehouse, product=self.product, quantity=Decimal("10"))
        release_reservation(reservation=reservation)
        with self.assertRaises(ApplicationError):
            release_reservation(reservation=reservation)

    def test_reserved_quantity_never_negative(self):
        reservation = reserve_stock(tenant=self.tenant, warehouse=self.warehouse, product=self.product, quantity=Decimal("10"))
        release_reservation(reservation=reservation)
        balance = self.warehouse.inventory_balances.get(item=reservation.item)
        self.assertGreaterEqual(balance.reserved_quantity, Decimal("0"))

    def test_reservation_quantity_must_be_positive(self):
        with self.assertRaises(ApplicationError):
            reserve_stock(tenant=self.tenant, warehouse=self.warehouse, product=self.product, quantity=Decimal("0"))


class StockReservationAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="RSV-API-1")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("50"))

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_reserve_and_release_via_api(self):
        self.client.force_authenticate(user=self.owner)
        create_response = self.client.post(
            "/api/v1/inventory/reservations/",
            {"warehouse_id": str(self.warehouse.public_id), "product_id": str(self.product.public_id), "quantity": "15"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED, create_response.data)
        reservation_id = create_response.data["data"]["id"]

        release_response = self.client.post(f"/api/v1/inventory/reservations/{reservation_id}/release/", **self._headers())
        self.assertEqual(release_response.status_code, status.HTTP_200_OK)
        self.assertEqual(release_response.data["data"]["status"], "released")

    def test_over_reservation_rejected_via_api(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/inventory/reservations/",
            {"warehouse_id": str(self.warehouse.public_id), "product_id": str(self.product.public_id), "quantity": "9999"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

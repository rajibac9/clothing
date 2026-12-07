"""Phase 08 spec sections 17-19, 46 — warehouse transfers."""

from decimal import Decimal

from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from apps.inventory.models import TransferStatus
from apps.inventory.services import (
    approve_transfer,
    cancel_transfer,
    complete_transfer,
    create_opening_stock,
    create_transfer,
    get_or_create_item,
)
from apps.warehouses.tests.factories import make_warehouse
from common.exceptions.exceptions import ApplicationError

from .factories import make_product, make_tenant_with_warehouse


class StockTransferServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse_a = make_tenant_with_warehouse()
        self.warehouse_b = make_warehouse(self.business, name="Warehouse B", code="WHB")
        self.product = make_product(self.tenant, sku="XFER-1")
        create_opening_stock(warehouse=self.warehouse_a, product=self.product, quantity=Decimal("50"))
        self.item = get_or_create_item(product=self.product)

    def _create(self, quantity="20"):
        return create_transfer(
            tenant=self.tenant,
            source_warehouse=self.warehouse_a,
            destination_warehouse=self.warehouse_b,
            lines=[{"item": self.item, "quantity": Decimal(quantity)}],
            requested_by=self.owner,
        )

    def test_full_lifecycle_moves_stock(self):
        transfer = self._create("20")
        approve_transfer(transfer=transfer, approved_by=self.owner)
        transfer.refresh_from_db()
        self.assertEqual(transfer.status, TransferStatus.APPROVED)

        complete_transfer(transfer=transfer, completed_by=self.owner)
        transfer.refresh_from_db()
        self.assertEqual(transfer.status, TransferStatus.COMPLETED)

        source_balance = self.warehouse_a.inventory_balances.get(item=self.item)
        destination_balance = self.warehouse_b.inventory_balances.get(item=self.item)
        self.assertEqual(source_balance.on_hand_quantity, Decimal("30"))
        self.assertEqual(destination_balance.on_hand_quantity, Decimal("20"))

    def test_same_warehouse_rejected(self):
        with self.assertRaises(ApplicationError):
            create_transfer(
                tenant=self.tenant,
                source_warehouse=self.warehouse_a,
                destination_warehouse=self.warehouse_a,
                lines=[{"item": self.item, "quantity": Decimal("1")}],
            )

    def test_insufficient_stock_rejected_at_completion(self):
        transfer = self._create("999")
        approve_transfer(transfer=transfer, approved_by=self.owner)
        with self.assertRaises(ApplicationError):
            complete_transfer(transfer=transfer, completed_by=self.owner)

        # Rejected atomically — neither side moved.
        source_balance = self.warehouse_a.inventory_balances.get(item=self.item)
        self.assertEqual(source_balance.on_hand_quantity, Decimal("50"))
        self.assertFalse(self.warehouse_b.inventory_balances.filter(item=self.item).exists())

    def test_invalid_status_transition_rejected(self):
        transfer = self._create()
        with self.assertRaises(ApplicationError):
            complete_transfer(transfer=transfer, completed_by=self.owner)  # DRAFT -> COMPLETED not allowed

    def test_cannot_complete_twice(self):
        transfer = self._create()
        approve_transfer(transfer=transfer, approved_by=self.owner)
        complete_transfer(transfer=transfer, completed_by=self.owner)
        with self.assertRaises(ApplicationError):
            complete_transfer(transfer=transfer, completed_by=self.owner)

    def test_cancel_draft_transfer(self):
        transfer = self._create()
        cancel_transfer(transfer=transfer)
        transfer.refresh_from_db()
        self.assertEqual(transfer.status, TransferStatus.CANCELLED)
        # No stock movement occurred.
        source_balance = self.warehouse_a.inventory_balances.get(item=self.item)
        self.assertEqual(source_balance.on_hand_quantity, Decimal("50"))

    def test_cannot_cancel_completed_transfer(self):
        transfer = self._create()
        approve_transfer(transfer=transfer, approved_by=self.owner)
        complete_transfer(transfer=transfer, completed_by=self.owner)
        with self.assertRaises(ApplicationError):
            cancel_transfer(transfer=transfer)

    def test_cross_tenant_warehouse_rejected(self):
        other_tenant, _o, _b, other_warehouse = make_tenant_with_warehouse()
        with self.assertRaises(ApplicationError):
            create_transfer(
                tenant=self.tenant,
                source_warehouse=self.warehouse_a,
                destination_warehouse=other_warehouse,
                lines=[{"item": self.item, "quantity": Decimal("1")}],
            )

    def test_transfer_requires_at_least_one_line(self):
        with self.assertRaises(ApplicationError):
            create_transfer(
                tenant=self.tenant, source_warehouse=self.warehouse_a, destination_warehouse=self.warehouse_b, lines=[]
            )


class StockTransferAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse_a = make_tenant_with_warehouse()
        self.warehouse_b = make_warehouse(self.business, name="Warehouse B API", code="WHBAPI")
        self.product = make_product(self.tenant, sku="XFER-API-1")
        create_opening_stock(warehouse=self.warehouse_a, product=self.product, quantity=Decimal("40"))

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _create_payload(self, quantity="10"):
        return {
            "source_warehouse_id": str(self.warehouse_a.public_id),
            "destination_warehouse_id": str(self.warehouse_b.public_id),
            "lines": [{"product_id": str(self.product.public_id), "quantity": quantity}],
        }

    def test_create_approve_complete_via_api(self):
        self.client.force_authenticate(user=self.owner)
        create_response = self.client.post("/api/v1/inventory/transfers/", self._create_payload(), format="json", **self._headers())
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED, create_response.data)
        transfer_id = create_response.data["data"]["id"]

        approve_response = self.client.post(f"/api/v1/inventory/transfers/{transfer_id}/approve/", **self._headers())
        self.assertEqual(approve_response.status_code, status.HTTP_200_OK)
        self.assertEqual(approve_response.data["data"]["status"], "approved")

        complete_response = self.client.post(f"/api/v1/inventory/transfers/{transfer_id}/complete/", **self._headers())
        self.assertEqual(complete_response.status_code, status.HTTP_200_OK)
        self.assertEqual(complete_response.data["data"]["status"], "completed")

    def test_cannot_edit_lines_after_approval(self):
        self.client.force_authenticate(user=self.owner)
        create_response = self.client.post("/api/v1/inventory/transfers/", self._create_payload(), format="json", **self._headers())
        transfer_id = create_response.data["data"]["id"]
        self.client.post(f"/api/v1/inventory/transfers/{transfer_id}/approve/", **self._headers())

        patch_response = self.client.patch(
            f"/api/v1/inventory/transfers/{transfer_id}/", {"notes": "changed"}, format="json", **self._headers()
        )
        self.assertEqual(patch_response.status_code, status.HTTP_400_BAD_REQUEST)

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from .factories import make_fulfilled_sales_order, make_product, make_tenant_with_warehouse, system_damaged_reason


class SalesReturnAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="API-RET-1")
        self.sales_order = make_fulfilled_sales_order(self.tenant, self.warehouse, self.product, quantity=Decimal("4"), unit_price=Decimal("25"), actor=self.owner)
        self.so_line = self.sales_order.lines.first()
        self.client.force_authenticate(user=self.owner)

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _create_return_with_line(self, quantity="2"):
        create_response = self.client.post(
            "/api/v1/returns/", {"sales_order_id": str(self.sales_order.public_id)}, format="json", **self._headers()
        )
        return_id = create_response.data["data"]["id"]
        self.client.post(
            f"/api/v1/returns/{return_id}/lines/",
            {
                "sales_order_line_id": self.so_line.id,
                "reason_id": str(system_damaged_reason().public_id),
                "quantity": quantity,
                "is_restockable": False,
            },
            format="json",
            **self._headers(),
        )
        return return_id

    def test_add_line_via_api_updates_total_refund_amount(self):
        """Regression test: `self.get_object()` fetches through a
        `.prefetch_related('lines', ...)` queryset, so a naive
        `sales_return.lines.all()` inside the recalculation would read a
        stale (pre-add), cached, empty queryset and silently leave
        `total_refund_amount` at 0 — caught via live smoke testing."""
        create_response = self.client.post(
            "/api/v1/returns/", {"sales_order_id": str(self.sales_order.public_id)}, format="json", **self._headers()
        )
        return_id = create_response.data["data"]["id"]
        add_line_response = self.client.post(
            f"/api/v1/returns/{return_id}/lines/",
            {"sales_order_line_id": self.so_line.id, "reason_id": str(system_damaged_reason().public_id), "quantity": "2"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(add_line_response.data["data"]["total_refund_amount"], "50.0000")

        get_response = self.client.get(f"/api/v1/returns/{return_id}/", **self._headers())
        self.assertEqual(get_response.data["data"]["total_refund_amount"], "50.0000")

    def test_create_return(self):
        response = self.client.post(
            "/api/v1/returns/", {"sales_order_id": str(self.sales_order.public_id)}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertTrue(response.data["data"]["return_number"].startswith("RET-"))

    def test_add_line_and_full_lifecycle(self):
        return_id = self._create_return_with_line()

        submit_response = self.client.post(f"/api/v1/returns/{return_id}/submit/", format="json", **self._headers())
        self.assertEqual(submit_response.status_code, status.HTTP_200_OK, submit_response.data)
        self.assertEqual(submit_response.data["data"]["status"], "requested")

        approve_response = self.client.post(f"/api/v1/returns/{return_id}/approve/", format="json", **self._headers())
        self.assertEqual(approve_response.status_code, status.HTTP_200_OK)

        receive_response = self.client.post(f"/api/v1/returns/{return_id}/receive/", format="json", **self._headers())
        self.assertEqual(receive_response.status_code, status.HTTP_200_OK)

        complete_response = self.client.post(f"/api/v1/returns/{return_id}/complete/", format="json", **self._headers())
        self.assertEqual(complete_response.status_code, status.HTTP_200_OK, complete_response.data)
        self.assertEqual(complete_response.data["data"]["status"], "completed")

    def test_reject_requires_reason(self):
        return_id = self._create_return_with_line()
        self.client.post(f"/api/v1/returns/{return_id}/submit/", format="json", **self._headers())
        response = self.client.post(f"/api/v1/returns/{return_id}/reject/", {}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_reject_with_reason(self):
        return_id = self._create_return_with_line()
        self.client.post(f"/api/v1/returns/{return_id}/submit/", format="json", **self._headers())
        response = self.client.post(
            f"/api/v1/returns/{return_id}/reject/", {"rejection_reason": "Outside return window"}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["status"], "rejected")

    def test_cancel_via_delete(self):
        return_id = self._create_return_with_line()
        response = self.client.delete(f"/api/v1/returns/{return_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

    def test_return_more_than_available_rejected(self):
        return_id = self._create_return_with_line(quantity="2")
        response = self.client.post(
            f"/api/v1/returns/{return_id}/lines/",
            {"sales_order_line_id": self.so_line.id, "reason_id": str(system_damaged_reason().public_id), "quantity": "3"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_list_return_reasons(self):
        response = self.client.get("/api/v1/returns/reasons/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = {r["code"] for r in response.data["results"]}
        self.assertIn("DAMAGED", codes)

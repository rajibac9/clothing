from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from .factories import make_product, make_sales_order_with_total, make_tenant_with_warehouse, system_cash_method


class PaymentAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.product = make_product(self.tenant, sku="API-1")
        self.sales_order = make_sales_order_with_total(self.tenant, self.warehouse, self.product, quantity=Decimal("1"), unit_price=Decimal("80"))
        self.client.force_authenticate(user=self.owner)

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_create_payment(self):
        response = self.client.post(
            "/api/v1/payments/", {"sales_order_id": str(self.sales_order.public_id)}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertTrue(response.data["success"])
        self.assertEqual(response.data["data"]["amount_due"], "80.0000")

    def test_process_cash_payment(self):
        create_response = self.client.post(
            "/api/v1/payments/", {"sales_order_id": str(self.sales_order.public_id)}, format="json", **self._headers()
        )
        payment_id = create_response.data["data"]["id"]
        response = self.client.post(
            f"/api/v1/payments/{payment_id}/process/",
            {"payment_method_id": str(system_cash_method().public_id), "amount": "80"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["status"], "success")

    def test_cancel_payment(self):
        create_response = self.client.post(
            "/api/v1/payments/", {"sales_order_id": str(self.sales_order.public_id)}, format="json", **self._headers()
        )
        payment_id = create_response.data["data"]["id"]
        response = self.client.post(f"/api/v1/payments/{payment_id}/cancel/", format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["status"], "cancelled")

    def test_refund_flow(self):
        create_response = self.client.post(
            "/api/v1/payments/", {"sales_order_id": str(self.sales_order.public_id)}, format="json", **self._headers()
        )
        payment_id = create_response.data["data"]["id"]
        process_response = self.client.post(
            f"/api/v1/payments/{payment_id}/process/",
            {"payment_method_id": str(system_cash_method().public_id), "amount": "80"},
            format="json",
            **self._headers(),
        )
        transaction_id = process_response.data["data"]["id"]
        refund_response = self.client.post(
            f"/api/v1/payments/{payment_id}/refund/",
            {"transaction_id": transaction_id, "amount": "80", "reason": "customer return"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(refund_response.status_code, status.HTTP_201_CREATED, refund_response.data)
        self.assertEqual(refund_response.data["data"]["transaction_type"], "refund")
        self.assertEqual(refund_response.data["data"]["status"], "success")

    def test_list_payment_methods_includes_system_methods(self):
        response = self.client.get("/api/v1/payments/methods/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = {m["code"] for m in response.data["results"]}
        self.assertIn("CASH", codes)

    def test_cannot_update_system_payment_method(self):
        methods_response = self.client.get("/api/v1/payments/methods/?is_active=true", **self._headers())
        cash = next(m for m in methods_response.data["results"] if m["code"] == "CASH")
        response = self.client.patch(f"/api/v1/payments/methods/{cash['id']}/", {"name": "Renamed"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_create_and_deactivate_provider(self):
        create_response = self.client.post(
            "/api/v1/payments/providers/",
            {"name": "My Gateway", "code": "MYGW", "provider_type": "gateway"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED, create_response.data)
        provider_id = create_response.data["data"]["id"]
        delete_response = self.client.delete(f"/api/v1/payments/providers/{provider_id}/", **self._headers())
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)

    def test_webhook_endpoint_rejects_with_mock_adapter(self):
        response = self.client.post("/api/v1/payments/webhooks/mock/", {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data["success"])

    def test_transaction_list_is_read_only(self):
        response = self.client.get("/api/v1/payments/transactions/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        response = self.client.post("/api/v1/payments/transactions/", {}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from .factories import make_category, make_payee, make_tenant_with_business, system_cash_method


class ExpenseAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.category = make_category(self.tenant, name="Rent", code="RENTAPI")
        self.client.force_authenticate(user=self.owner)

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_create_expense(self):
        response = self.client.post(
            "/api/v1/expenses/",
            {"category_id": str(self.category.public_id), "expense_date": "2026-01-15", "currency": "NPR", "subtotal": "150.00"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertTrue(response.data["success"])
        self.assertEqual(response.data["data"]["total_amount"], "150.0000")
        self.assertTrue(response.data["data"]["expense_number"].startswith("EXP-"))

    def test_client_supplied_total_amount_ignored(self):
        response = self.client.post(
            "/api/v1/expenses/",
            {
                "category_id": str(self.category.public_id), "expense_date": "2026-01-15", "currency": "NPR",
                "subtotal": "100.00", "total_amount": "999999.00",  # not a real field — must be ignored
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["total_amount"], "100.0000")

    def test_full_workflow_via_api(self):
        create_response = self.client.post(
            "/api/v1/expenses/",
            {"category_id": str(self.category.public_id), "expense_date": "2026-01-15", "currency": "NPR", "subtotal": "100.00"},
            format="json",
            **self._headers(),
        )
        expense_id = create_response.data["data"]["id"]

        submit_response = self.client.post(f"/api/v1/expenses/{expense_id}/submit/", format="json", **self._headers())
        self.assertEqual(submit_response.status_code, status.HTTP_200_OK, submit_response.data)
        self.assertEqual(submit_response.data["data"]["status"], "submitted")

        from apps.roles.tests.factories import add_member, make_user

        approver = make_user("api_approver")
        add_member(self.tenant, approver, role_codes=["ACCOUNTANT"])
        self.client.force_authenticate(user=approver)
        approve_response = self.client.post(f"/api/v1/expenses/{expense_id}/approve/", format="json", **self._headers())
        self.assertEqual(approve_response.status_code, status.HTTP_200_OK, approve_response.data)

        pay_response = self.client.post(
            f"/api/v1/expenses/{expense_id}/pay/",
            {"payment_method_id": str(system_cash_method().public_id), "payment_reference": "REF-001"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(pay_response.status_code, status.HTTP_200_OK, pay_response.data)
        self.assertEqual(pay_response.data["data"]["status"], "paid")

    def test_reject_requires_reason(self):
        create_response = self.client.post(
            "/api/v1/expenses/",
            {"category_id": str(self.category.public_id), "expense_date": "2026-01-15", "currency": "NPR", "subtotal": "50"},
            format="json",
            **self._headers(),
        )
        expense_id = create_response.data["data"]["id"]
        self.client.post(f"/api/v1/expenses/{expense_id}/submit/", format="json", **self._headers())
        response = self.client.post(f"/api/v1/expenses/{expense_id}/reject/", {}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_delete_draft_expense(self):
        create_response = self.client.post(
            "/api/v1/expenses/",
            {"category_id": str(self.category.public_id), "expense_date": "2026-01-15", "currency": "NPR", "subtotal": "50"},
            format="json",
            **self._headers(),
        )
        expense_id = create_response.data["data"]["id"]
        response = self.client.delete(f"/api/v1/expenses/{expense_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

    def test_upload_and_list_attachments(self):
        create_response = self.client.post(
            "/api/v1/expenses/",
            {"category_id": str(self.category.public_id), "expense_date": "2026-01-15", "currency": "NPR", "subtotal": "50"},
            format="json",
            **self._headers(),
        )
        expense_id = create_response.data["data"]["id"]
        upload_response = self.client.post(
            f"/api/v1/expenses/{expense_id}/attachments/",
            {"file_url": "https://files.example.com/receipt.pdf", "file_name": "receipt.pdf", "file_type": "application/pdf"},
            format="json",
            **self._headers(),
        )
        self.assertEqual(upload_response.status_code, status.HTTP_201_CREATED, upload_response.data)
        attachment_id = upload_response.data["data"]["id"]

        list_response = self.client.get(f"/api/v1/expenses/{expense_id}/attachments/", **self._headers())
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_response.data["results"]), 1)

        delete_response = self.client.delete(f"/api/v1/expense-attachments/{attachment_id}/", **self._headers())
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)

    def test_search_and_filter(self):
        self.client.post(
            "/api/v1/expenses/",
            {"category_id": str(self.category.public_id), "expense_date": "2026-01-15", "currency": "NPR", "subtotal": "50", "description": "January rent"},
            format="json",
            **self._headers(),
        )
        response = self.client.get("/api/v1/expenses/?search=rent", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["results"]), 1)

        response2 = self.client.get(f"/api/v1/expenses/?category={self.category.public_id}&status=draft", **self._headers())
        self.assertEqual(len(response2.data["results"]), 1)

        response3 = self.client.get("/api/v1/expenses/?status=paid", **self._headers())
        self.assertEqual(len(response3.data["results"]), 0)

    def test_list_categories_and_payees(self):
        make_payee(self.tenant, name="Landlord Co")
        response = self.client.get("/api/v1/expense-categories/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("RENTAPI", [c["code"] for c in response.data["results"]])

        response2 = self.client.get("/api/v1/expense-payees/", **self._headers())
        self.assertEqual(response2.status_code, status.HTTP_200_OK)
        self.assertIn("Landlord Co", [p["name"] for p in response2.data["results"]])

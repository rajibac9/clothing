"""Generic attachment API — spec sections 9-10, 55, 75-77."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.roles.tests.factories import add_member, make_user
from apps.suppliers.tests.factories import make_supplier

from .factories import make_pdf_upload, make_tenant_with_business


class AttachmentAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.supplier = make_supplier(self.tenant)

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_attach_and_list(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/attachments/",
            {"entity_type": "SUPPLIER", "entity_id": str(self.supplier.public_id), "file": make_pdf_upload(), "label": "Contract"},
            format="multipart", **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

        response = self.client.get(
            f"/api/v1/attachments/?entity_type=SUPPLIER&entity_id={self.supplier.public_id}", **self._headers()
        )
        # A plain list response is untouched by SuccessEnvelopeMixin (no
        # "data" wrapper) — same precedent as GET /products/{id}/images/.
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["label"], "Contract")

    def test_unknown_entity_type_rejected(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/attachments/?entity_type=NOT_A_TYPE&entity_id=1", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_expense_is_not_in_the_generic_allowlist(self):
        """spec sections 9-10, Development Rule 101/102 — Expense already
        has its own ExpenseAttachment; this app never builds a second,
        competing mechanism for it."""
        from apps.documents.registry import attachable_entity_types

        self.assertNotIn("EXPENSE", attachable_entity_types())
        self.assertNotIn("EMPLOYEE", attachable_entity_types())

    def test_cashier_cannot_upload_supplier_document(self):
        cashier = make_user("cashier_no_supplier_doc")
        add_member(self.tenant, cashier, role_codes=["CASHIER"])
        self.client.force_authenticate(user=cashier)
        response = self.client.post(
            "/api/v1/attachments/",
            {"entity_type": "SUPPLIER", "entity_id": str(self.supplier.public_id), "file": make_pdf_upload()},
            format="multipart", **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_removing_attachment_soft_deletes_unreferenced_file(self):
        from apps.documents.models import File

        self.client.force_authenticate(user=self.owner)
        create_response = self.client.post(
            "/api/v1/attachments/",
            {"entity_type": "SUPPLIER", "entity_id": str(self.supplier.public_id), "file": make_pdf_upload()},
            format="multipart", **self._headers(),
        )
        attachment_id = create_response.data["data"]["id"]
        response = self.client.delete(
            f"/api/v1/attachments/{attachment_id}/?entity_type=SUPPLIER&entity_id={self.supplier.public_id}",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(File.objects.get().status, "deleted")

    def test_deleting_without_reresolving_the_entity_is_impossible(self):
        """The endpoint structurally requires entity_type/entity_id on
        DELETE too — there is no bare `/attachments/{id}/` path at all
        (spec section 10's own 'never assume an object id alone grants
        access')."""
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete("/api/v1/attachments/1/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

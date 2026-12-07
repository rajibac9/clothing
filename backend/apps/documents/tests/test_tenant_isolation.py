"""Mandatory tenant isolation — spec sections 11, 89, Development Rule 12."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.documents.choices import DocumentType
from apps.roles.tests.factories import add_member

from .factories import make_pdf_upload, make_tenant_with_business


class TenantIsolationTests(APITestCase):
    def setUp(self):
        self.tenant_a, self.owner_a, self.business_a = make_tenant_with_business()
        self.tenant_b, self.owner_b, self.business_b = make_tenant_with_business()

    def _headers(self, tenant):
        return {"HTTP_X_TENANT_ID": str(tenant.public_id)}

    def _upload(self, tenant, owner):
        self.client.force_authenticate(user=owner)
        response = self.client.post(
            "/api/v1/documents/", {"file": make_pdf_upload(), "document_type": DocumentType.OTHER, "title": "X"},
            format="multipart", **self._headers(tenant),
        )
        return response.data["data"]["id"]

    def test_list_never_shows_another_tenants_documents(self):
        self._upload(self.tenant_a, self.owner_a)
        self._upload(self.tenant_b, self.owner_b)

        self.client.force_authenticate(user=self.owner_a)
        response = self.client.get("/api/v1/documents/", **self._headers(self.tenant_a))
        self.assertEqual(response.data["count"], 1)

    def test_cannot_retrieve_another_tenants_document_by_id(self):
        doc_id_b = self._upload(self.tenant_b, self.owner_b)
        self.client.force_authenticate(user=self.owner_a)
        response = self.client.get(f"/api/v1/documents/{doc_id_b}/", **self._headers(self.tenant_a))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_download_another_tenants_document(self):
        doc_id_b = self._upload(self.tenant_b, self.owner_b)
        self.client.force_authenticate(user=self.owner_a)
        response = self.client.get(f"/api/v1/documents/{doc_id_b}/download/", **self._headers(self.tenant_a))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_delete_another_tenants_document(self):
        doc_id_b = self._upload(self.tenant_b, self.owner_b)
        self.client.force_authenticate(user=self.owner_a)
        response = self.client.delete(f"/api/v1/documents/{doc_id_b}/", **self._headers(self.tenant_a))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_storage_usage_is_per_business_not_global(self):
        self._upload(self.tenant_a, self.owner_a)
        from apps.documents.services import get_or_create_storage_usage

        usage_a = get_or_create_storage_usage(self.business_a)
        usage_b = get_or_create_storage_usage(self.business_b)
        self.assertGreater(usage_a.bytes_used, 0)
        self.assertEqual(usage_b.bytes_used, 0)

    def test_supplier_attachment_cross_tenant_lookup_404s(self):
        from apps.suppliers.tests.factories import make_supplier

        supplier_b = make_supplier(self.tenant_b)
        add_member(self.tenant_a, self.owner_a, role_codes=[])  # already STORE_OWNER
        self.client.force_authenticate(user=self.owner_a)
        response = self.client.get(
            f"/api/v1/attachments/?entity_type=SUPPLIER&entity_id={supplier_b.public_id}", **self._headers(self.tenant_a)
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

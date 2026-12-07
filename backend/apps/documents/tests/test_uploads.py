"""Basic upload/document lifecycle — spec sections 53-54, 88."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.documents.choices import DocumentStatus, DocumentType
from apps.documents.models import Document, File
from apps.roles.tests.factories import add_member, make_user

from .factories import make_pdf_upload, make_tenant_with_business


class DocumentUploadAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.manager = make_user("doc_upload_mgr")
        add_member(self.tenant, self.manager, role_codes=["STORE_MANAGER"])

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_upload_creates_document_and_file(self):
        self.client.force_authenticate(user=self.manager)
        response = self.client.post(
            "/api/v1/documents/",
            {"file": make_pdf_upload(), "document_type": DocumentType.SUPPLIER_DOCUMENT, "title": "Contract"},
            format="multipart", **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(Document.objects.count(), 1)
        self.assertEqual(File.objects.count(), 1)
        self.assertEqual(response.data["data"]["title"], "Contract")
        self.assertEqual(response.data["data"]["file"]["mime_type"], "application/pdf")

    def test_list_and_retrieve(self):
        self.client.force_authenticate(user=self.manager)
        create_response = self.client.post(
            "/api/v1/documents/", {"file": make_pdf_upload(), "document_type": DocumentType.OTHER, "title": "X"},
            format="multipart", **self._headers(),
        )
        doc_id = create_response.data["data"]["id"]

        list_response = self.client.get("/api/v1/documents/", **self._headers())
        self.assertEqual(list_response.data["count"], 1)

        detail_response = self.client.get(f"/api/v1/documents/{doc_id}/", **self._headers())
        self.assertEqual(detail_response.status_code, status.HTTP_200_OK)

    def test_download(self):
        self.client.force_authenticate(user=self.manager)
        create_response = self.client.post(
            "/api/v1/documents/", {"file": make_pdf_upload(), "document_type": DocumentType.OTHER, "title": "X"},
            format="multipart", **self._headers(),
        )
        doc_id = create_response.data["data"]["id"]
        response = self.client.get(f"/api/v1/documents/{doc_id}/download/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Content-Type"], "application/pdf")
        self.assertIn("attachment", response["Content-Disposition"])
        self.assertEqual(response["X-Content-Type-Options"], "nosniff")

    def test_patch_title_description(self):
        self.client.force_authenticate(user=self.manager)
        create_response = self.client.post(
            "/api/v1/documents/", {"file": make_pdf_upload(), "document_type": DocumentType.OTHER, "title": "X"},
            format="multipart", **self._headers(),
        )
        doc_id = create_response.data["data"]["id"]
        response = self.client.patch(f"/api/v1/documents/{doc_id}/", {"title": "Renamed"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["title"], "Renamed")

    def test_draft_document_can_be_deleted(self):
        # STORE_MANAGER doesn't hold documents.document.delete by design
        # (see docs/documents/DOCUMENT_PERMISSIONS.md) — only the owner
        # (or accountant) can, so this exercises the owner's own path.
        document = Document.objects.create(tenant=self.tenant, document_type=DocumentType.OTHER, title="Draft", status=DocumentStatus.DRAFT)
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/documents/{document.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

    def test_generated_document_cannot_be_deleted_outright(self):
        self.client.force_authenticate(user=self.owner)
        create_response = self.client.post(
            "/api/v1/documents/", {"file": make_pdf_upload(), "document_type": DocumentType.OTHER, "title": "X"},
            format="multipart", **self._headers(),
        )
        doc_id = create_response.data["data"]["id"]
        response = self.client.delete(f"/api/v1/documents/{doc_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_finalize_cancel_archive(self):
        self.client.force_authenticate(user=self.owner)
        create_response = self.client.post(
            "/api/v1/documents/", {"file": make_pdf_upload(), "document_type": DocumentType.OTHER, "title": "X"},
            format="multipart", **self._headers(),
        )
        doc_id = create_response.data["data"]["id"]

        response = self.client.post(f"/api/v1/documents/{doc_id}/finalize/", **self._headers())
        self.assertEqual(response.data["data"]["status"], DocumentStatus.FINAL)

        response = self.client.post(f"/api/v1/documents/{doc_id}/archive/", **self._headers())
        self.assertEqual(response.data["data"]["status"], DocumentStatus.ARCHIVED)

"""Security — spec sections 66-69, 96."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.documents.choices import DocumentType
from apps.documents.storage import get_storage_backend
from apps.roles.tests.factories import add_member

from .factories import make_image_upload, make_pdf_upload, make_tenant_with_business


class PathTraversalTests(APITestCase):
    def test_malicious_filename_never_reaches_the_storage_key(self):
        tenant, owner, business = make_tenant_with_business()
        from apps.documents import services

        malicious = make_image_upload(name="../../../../etc/passwd")
        file_obj = services.upload_file(
            tenant=tenant, uploaded_by=owner, uploaded_file=malicious,
            allowed_mime_types={"image/jpeg": [".jpg"]}, max_size=5 * 1024 * 1024,
        )
        self.assertNotIn("..", file_obj.storage_key)
        backend = get_storage_backend(file_obj.visibility)
        # The key stays confined to this tenant's own subtree — never escapes it.
        self.assertTrue(file_obj.storage_key.startswith(f"tenant/{tenant.public_id}/"))
        self.assertTrue(backend.exists(key=file_obj.storage_key))


class IDORTests(APITestCase):
    def setUp(self):
        self.tenant_a, self.owner_a, self.business_a = make_tenant_with_business()
        self.tenant_b, self.owner_b, self.business_b = make_tenant_with_business()

    def _headers(self, tenant):
        return {"HTTP_X_TENANT_ID": str(tenant.public_id)}

    def test_guessing_another_tenants_document_id_fails(self):
        self.client.force_authenticate(user=self.owner_b)
        create_response = self.client.post(
            "/api/v1/documents/", {"file": make_pdf_upload(), "document_type": DocumentType.OTHER, "title": "Secret"},
            format="multipart", **self._headers(self.tenant_b),
        )
        secret_doc_id = create_response.data["data"]["id"]

        self.client.force_authenticate(user=self.owner_a)
        response = self.client.get(f"/api/v1/documents/{secret_doc_id}/", **self._headers(self.tenant_a))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_unauthenticated_download_denied(self):
        self.client.force_authenticate(user=self.owner_a)
        create_response = self.client.post(
            "/api/v1/documents/", {"file": make_pdf_upload(), "document_type": DocumentType.OTHER, "title": "X"},
            format="multipart", **self._headers(self.tenant_a),
        )
        doc_id = create_response.data["data"]["id"]
        self.client.force_authenticate(user=None)
        self.client.credentials()
        response = self.client.get(f"/api/v1/documents/{doc_id}/download/", **self._headers(self.tenant_a))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class DownloadHeaderTests(APITestCase):
    def test_pdf_never_rendered_inline_even_if_requested(self):
        tenant, owner, business = make_tenant_with_business()
        self.client.force_authenticate(user=owner)
        create_response = self.client.post(
            "/api/v1/documents/", {"file": make_pdf_upload(), "document_type": DocumentType.OTHER, "title": "X"},
            format="multipart", HTTP_X_TENANT_ID=str(tenant.public_id),
        )
        doc_id = create_response.data["data"]["id"]
        response = self.client.get(
            f"/api/v1/documents/{doc_id}/download/?inline=true", HTTP_X_TENANT_ID=str(tenant.public_id)
        )
        # inline rendering is ONLY ever honored for an actual image — a
        # PDF always comes back as a forced download (spec section 69).
        self.assertIn("attachment", response["Content-Disposition"])

    def test_image_can_be_rendered_inline(self):
        tenant, owner, business = make_tenant_with_business()
        add_member(tenant, owner, role_codes=[])
        from apps.products.tests.factories import make_product
        from apps.products.services import ProductService

        product = make_product(tenant, selling_price=10)
        image = ProductService.add_image_file(product=product, uploaded_by=owner, uploaded_file=make_image_upload())
        from apps.documents.views.documents import _stream_file

        response = _stream_file(image.file, inline=True)
        self.assertIn("inline", response["Content-Disposition"])

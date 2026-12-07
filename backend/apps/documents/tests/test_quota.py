"""Storage quota tracking — spec sections 64-65, 97 (concurrency)."""

import threading

from django.db import connection
from django.test import TransactionTestCase
from rest_framework.test import APITestCase

from apps.documents import services
from apps.documents.choices import DocumentType

from .factories import make_image_upload, make_pdf_upload, make_tenant_with_business


class StorageUsageAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_usage_grows_with_uploads(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/documents/storage-usage/", **self._headers())
        self.assertEqual(response.data["data"]["bytes_used"], 0)

        self.client.post(
            "/api/v1/documents/", {"file": make_pdf_upload(), "document_type": DocumentType.OTHER, "title": "X"},
            format="multipart", **self._headers(),
        )
        response = self.client.get("/api/v1/documents/storage-usage/", **self._headers())
        self.assertGreater(response.data["data"]["bytes_used"], 0)

    def test_reconciliation_matches_actual_files(self):
        self.client.force_authenticate(user=self.owner)
        for _ in range(3):
            self.client.post(
                "/api/v1/documents/", {"file": make_pdf_upload(), "document_type": DocumentType.OTHER, "title": "X"},
                format="multipart", **self._headers(),
            )
        result = services.reconcile_storage_usage(self.business)
        self.assertTrue(result["matches"], result)


class ConcurrentUploadQuotaTests(TransactionTestCase):
    """spec section 65 — 'prevent quota bypass through concurrent
    uploads'. Real threads, a real transaction each — the same pattern
    apps.loyalty.tests.test_concurrency (Phase 20) established."""

    def test_concurrent_uploads_never_exceed_quota(self):
        tenant, owner, business = make_tenant_with_business()
        from apps.documents.models import StorageUsage

        usage = services.get_or_create_storage_usage(business)
        one_upload_size = len(make_image_upload().read())
        usage.quota_bytes = one_upload_size + 10  # room for exactly ONE upload
        usage.save(update_fields=["quota_bytes"])

        results = []

        def _attempt():
            try:
                services.upload_file(
                    tenant=tenant, uploaded_by=owner, uploaded_file=make_image_upload(),
                    allowed_mime_types={"image/jpeg": [".jpg"]}, max_size=5 * 1024 * 1024,
                )
                results.append("ok")
            except Exception:
                results.append("rejected")
            finally:
                connection.close()

        threads = [threading.Thread(target=_attempt) for _ in range(5)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        self.assertEqual(results.count("ok"), 1)
        self.assertEqual(results.count("rejected"), 4)
        final_usage = StorageUsage.objects.get(business=business)
        self.assertLessEqual(final_usage.bytes_used, final_usage.quota_bytes)

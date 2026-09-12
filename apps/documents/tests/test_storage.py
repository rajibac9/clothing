"""Storage abstraction + failure resilience — spec sections 25-29, 66, 95."""

from unittest.mock import patch

from django.test import TestCase

from apps.documents import services
from apps.documents.choices import StorageProvider, StorageVisibility
from apps.documents.storage import LocalStorageBackend, get_storage_backend
from common.exceptions.exceptions import ApplicationError

from .factories import make_image_upload, make_tenant_with_business


class StorageBackendTests(TestCase):
    def test_local_backend_roundtrip(self):
        backend = get_storage_backend(StorageVisibility.PRIVATE)
        self.assertIsInstance(backend, LocalStorageBackend)
        key = backend.generate_key(tenant_public_id="tenant-x", extension=".pdf")
        self.assertTrue(key.startswith("tenant/tenant-x/"))
        self.assertTrue(key.endswith(".pdf"))

        import io

        backend.upload(key=key, content=io.BytesIO(b"hello world"))
        self.assertTrue(backend.exists(key=key))
        with backend.open(key=key) as f:
            self.assertEqual(f.read(), b"hello world")
        backend.delete(key=key)
        self.assertFalse(backend.exists(key=key))

    def test_generated_keys_never_collide_for_different_uploads(self):
        backend = get_storage_backend(StorageVisibility.PRIVATE)
        keys = {backend.generate_key(tenant_public_id="t", extension="jpg") for _ in range(50)}
        self.assertEqual(len(keys), 50)  # spec section 27

    def test_unimplemented_provider_raises(self):
        from apps.documents.storage import _build_backend

        with self.assertRaises(NotImplementedError):
            _build_backend(StorageProvider.S3, StorageVisibility.PRIVATE)

    def test_public_and_private_use_different_roots(self):
        public_backend = get_storage_backend(StorageVisibility.PUBLIC)
        private_backend = get_storage_backend(StorageVisibility.PRIVATE)
        self.assertIsNot(public_backend, private_backend)
        self.assertNotEqual(public_backend._fs.location, private_backend._fs.location)


class StorageFailureTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_storage_outage_leaves_no_orphaned_file_row_or_quota_charge(self):
        from apps.documents.models import File
        from apps.documents.services import get_or_create_storage_usage

        with patch.object(LocalStorageBackend, "upload", side_effect=OSError("disk full")):
            with self.assertRaises(ApplicationError):
                services.upload_file(
                    tenant=self.tenant, uploaded_by=self.owner, uploaded_file=make_image_upload(),
                    allowed_mime_types={"image/jpeg": [".jpg"]}, max_size=5 * 1024 * 1024,
                )
        self.assertEqual(File.objects.count(), 0)
        usage = get_or_create_storage_usage(self.business)
        self.assertEqual(usage.bytes_used, 0)  # reserved, then released on failure

    def test_quota_exceeded_rejects_before_touching_storage(self):
        from apps.documents.models import File
        from apps.documents.services import get_or_create_storage_usage

        usage = get_or_create_storage_usage(self.business)
        usage.quota_bytes = 1  # smaller than any real upload
        usage.save(update_fields=["quota_bytes"])

        with self.assertRaises(ApplicationError):
            services.upload_file(
                tenant=self.tenant, uploaded_by=self.owner, uploaded_file=make_image_upload(),
                allowed_mime_types={"image/jpeg": [".jpg"]}, max_size=5 * 1024 * 1024,
            )
        self.assertEqual(File.objects.count(), 0)

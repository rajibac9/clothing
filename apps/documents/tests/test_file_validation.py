"""File validation — spec sections 19-24, 88."""

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase

from apps.documents import services
from apps.documents.constants import DOCUMENT_MIME_TYPES, IMAGE_MIME_TYPES
from common.exceptions.exceptions import ApplicationError

from .factories import make_fake_image_upload, make_image_upload, make_pdf_upload, make_tenant_with_business


class UploadValidationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def _upload(self, uploaded_file, allowed=IMAGE_MIME_TYPES, max_size=5 * 1024 * 1024):
        return services.upload_file(
            tenant=self.tenant, uploaded_by=self.owner, uploaded_file=uploaded_file,
            allowed_mime_types=allowed, max_size=max_size,
        )

    def test_valid_jpeg_accepted(self):
        file_obj = self._upload(make_image_upload())
        self.assertEqual(file_obj.mime_type, "image/jpeg")

    def test_valid_png_accepted(self):
        file_obj = self._upload(make_image_upload(name="p.png", fmt="PNG", content_type="image/png"))
        self.assertEqual(file_obj.mime_type, "image/png")

    def test_valid_pdf_accepted(self):
        file_obj = self._upload(make_pdf_upload(), allowed=DOCUMENT_MIME_TYPES, max_size=10 * 1024 * 1024)
        self.assertEqual(file_obj.mime_type, "application/pdf")

    def test_fake_image_content_rejected_despite_correct_extension_and_content_type(self):
        with self.assertRaises(ApplicationError):
            self._upload(make_fake_image_upload())

    def test_disguised_pdf_rejected_when_only_images_allowed(self):
        disguised = SimpleUploadedFile("photo.jpg", b"%PDF-1.4\nreal pdf bytes", content_type="image/jpeg")
        with self.assertRaises(ApplicationError):
            self._upload(disguised)

    def test_unsupported_type_rejected(self):
        exe = SimpleUploadedFile("virus.exe", b"MZ\x90\x00\x03", content_type="application/octet-stream")
        with self.assertRaises(ApplicationError):
            self._upload(exe, allowed=DOCUMENT_MIME_TYPES, max_size=10 * 1024 * 1024)

    def test_oversized_file_rejected(self):
        big = make_image_upload(size=(10, 10))
        with self.assertRaises(ApplicationError):
            self._upload(big, max_size=10)  # 10 bytes — anything real exceeds this

    def test_empty_file_rejected(self):
        empty = SimpleUploadedFile("empty.jpg", b"", content_type="image/jpeg")
        with self.assertRaises(ApplicationError):
            self._upload(empty)

    def test_absurd_image_dimensions_rejected(self):
        from apps.documents.constants import MAX_IMAGE_DIMENSION_PX
        from apps.documents.validators import validate_image_dimensions

        huge = make_image_upload(size=(MAX_IMAGE_DIMENSION_PX + 1, 10))
        with self.assertRaises(ApplicationError):
            validate_image_dimensions(huge)

    def test_checksum_is_sha256_hex(self):
        file_obj = self._upload(make_image_upload())
        self.assertEqual(len(file_obj.checksum), 64)
        int(file_obj.checksum, 16)  # raises ValueError if not valid hex

    def test_duplicate_upload_detected_but_not_merged(self):
        upload_a = make_image_upload()
        upload_b = make_image_upload()  # identical bytes
        file_a = self._upload(upload_a)
        file_b = self._upload(upload_b)
        self.assertEqual(file_a.checksum, file_b.checksum)
        self.assertNotEqual(file_a.pk, file_b.pk)  # never auto-merged — spec section 29

    def test_storage_key_never_uses_the_original_filename(self):
        # Django's own `UploadedFile.name` setter already strips any
        # directory component via `os.path.basename()` before this app
        # ever sees it — belt-and-suspenders: the STORAGE KEY is a fresh
        # server-generated UUID regardless, never derived from the name
        # at all (see storage.py), so even an upload library that didn't
        # do this sanitization couldn't reach outside this tenant's own
        # subtree.
        malicious_name = "../../../etc/passwd.jpg"
        uploaded = make_image_upload(name=malicious_name)
        self.assertEqual(uploaded.name, "passwd.jpg")  # confirms Django's own upstream sanitization
        file_obj = self._upload(uploaded)
        self.assertNotIn("..", file_obj.storage_key)
        self.assertNotIn("etc", file_obj.storage_key)
        self.assertTrue(file_obj.storage_key.startswith(f"tenant/{self.tenant.public_id}/"))

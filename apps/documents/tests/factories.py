import io

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from apps.roles.tests.factories import add_member, make_superuser, make_user  # noqa: F401
from apps.warehouses.tests.factories import make_tenant_with_owner_and_business, make_warehouse  # noqa: F401


def make_tenant_with_business():
    return make_tenant_with_owner_and_business()


def make_image_upload(name="photo.jpg", size=(50, 50), color="red", fmt="JPEG", content_type="image/jpeg"):
    buffer = io.BytesIO()
    Image.new("RGB", size, color=color).save(buffer, format=fmt)
    buffer.seek(0)
    return SimpleUploadedFile(name, buffer.read(), content_type=content_type)


def make_pdf_upload(name="doc.pdf", content=b"%PDF-1.4\n%mock pdf content\n%%EOF"):
    return SimpleUploadedFile(name, content, content_type="application/pdf")


def make_fake_image_upload(name="evil.jpg", content_type="image/jpeg"):
    """Real bytes that are NOT actually an image, despite the extension/
    content_type — the exact spec section 19/23 attack this app must
    reject."""
    return SimpleUploadedFile(name, b"this is not really a jpeg", content_type=content_type)

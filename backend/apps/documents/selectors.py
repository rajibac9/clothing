"""
Read-only helpers other apps use to render a `File` (spec sections 32-34,
48, 86) — never a raw storage path (spec section 34's own explicit
warning), and never a query any of them re-derives independently.
"""

from django.conf import settings

from .choices import FileRole, FileStatus, StorageVisibility


def public_url_for(file_obj):
    """The one sanctioned way to turn a PUBLIC `File` into a URL a
    browser/e-commerce frontend can load directly. Returns `None` for a
    PRIVATE file — there is deliberately no direct URL for one; it must
    go through `views.DocumentDownloadView` instead (spec section 30)."""
    if file_obj is None or file_obj.visibility != StorageVisibility.PUBLIC:
        return None
    # Always root-relative (exactly one leading slash) regardless of
    # whether PUBLIC_MEDIA_URL itself was configured with one — Django
    # 4+'s own default MEDIA_URL/STATIC_URL convention ("media/", no
    # leading slash) is fine for `static()`'s own urlpattern but would
    # otherwise produce a URL relative to the CALLING PAGE instead of the
    # API host root once handed to a frontend as a bare string.
    return f"/{settings.PUBLIC_MEDIA_URL.lstrip('/')}{file_obj.storage_key}"


def thumbnail_url_for(file_obj):
    thumbnail = file_obj.derived_files.filter(role=FileRole.THUMBNAIL, status=FileStatus.ACTIVE).first() if file_obj else None
    if thumbnail is None:
        return None
    return public_url_for(thumbnail)


def preview_payload(file_obj):
    """spec section 48 — metadata shaped for a frontend preview panel,
    never the bytes themselves."""
    if file_obj is None:
        return None
    payload = {
        "filename": file_obj.original_filename,
        "mime_type": file_obj.mime_type,
        "size": file_obj.file_size,
        "created_at": file_obj.created_at,
    }
    if file_obj.is_image:
        payload.update(width=file_obj.width, height=file_obj.height, thumbnail_url=thumbnail_url_for(file_obj))
        if file_obj.visibility == StorageVisibility.PUBLIC:
            payload["url"] = public_url_for(file_obj)
    return payload

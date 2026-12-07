"""
Upload validation (spec sections 19-24). Every check here runs on the
ACTUAL uploaded bytes — never on a client-supplied `Content-Type` header
or filename extension alone (spec section 23's own explicit warning).

`validate_upload()` is the ONE entry point `services.upload_file` calls;
it never returns a "maybe" — it either returns the sniffed, TRUSTED mime
type or raises `common.exceptions.exceptions.ApplicationError` with a
message safe to show a client (spec section 87 — never a stack trace).
"""

import io

from PIL import Image, UnidentifiedImageError

from common.exceptions.exceptions import ApplicationError

from .constants import FILE_SIGNATURES, IMAGE_MIME_TYPES, MAX_IMAGE_DIMENSION_PX


def _sniff_mime_type(head: bytes, allowed_mime_types):
    """Returns the real mime type by matching magic bytes against
    `constants.FILE_SIGNATURES`, restricted to `allowed_mime_types`
    (the caller's own allowlist — images-only for a product image,
    the full document allowlist for a general upload). Raises if the
    bytes don't match ANY signature in that allowlist."""
    for mime_type in allowed_mime_types:
        signatures = FILE_SIGNATURES.get(mime_type)
        if not signatures:
            continue
        if mime_type == "image/webp":
            if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
                return mime_type
            continue
        if any(head.startswith(sig) for sig in signatures):
            return mime_type

    # CSV/plain-text has no reliable magic number — allowed ONLY when the
    # caller's own allowlist explicitly includes it, and only after every
    # byte-signature check above has already failed to claim these bytes.
    if "text/csv" in allowed_mime_types:
        try:
            head.decode("utf-8")
            return "text/csv"
        except UnicodeDecodeError:
            pass

    raise ApplicationError("This file's content does not match any supported file type.")


def validate_upload(*, uploaded_file, allowed_mime_types, max_size):
    """
    `uploaded_file` is a Django `UploadedFile` (or any file-like object
    exposing `.size` and `.read()`/`.seek()`). Returns the TRUSTED,
    sniffed mime type. Never trusts `uploaded_file.content_type`.
    """
    if uploaded_file.size <= 0:
        raise ApplicationError("The uploaded file is empty.")
    if uploaded_file.size > max_size:
        raise ApplicationError(f"The uploaded file exceeds the maximum allowed size of {max_size // (1024 * 1024)} MB.")

    uploaded_file.seek(0)
    head = uploaded_file.read(64)
    uploaded_file.seek(0)

    mime_type = _sniff_mime_type(head, allowed_mime_types)

    if mime_type in IMAGE_MIME_TYPES:
        validate_image_dimensions(uploaded_file)

    return mime_type


def validate_image_dimensions(uploaded_file):
    """spec section 19 — opens the file with Pillow (which itself
    re-verifies the format from real content, independent of our own
    signature check above) and rejects anything absurdly large (a
    decompression-bomb-shaped file) or that Pillow can't actually decode
    despite passing the signature check."""
    uploaded_file.seek(0)
    try:
        with Image.open(io.BytesIO(uploaded_file.read())) as image:
            width, height = image.size  # already parsed from the header by Image.open() itself
            image.verify()  # raises if the file is truncated/corrupted despite a valid header
    except (UnidentifiedImageError, OSError):
        raise ApplicationError("This file is not a valid image.")
    finally:
        uploaded_file.seek(0)

    if width > MAX_IMAGE_DIMENSION_PX or height > MAX_IMAGE_DIMENSION_PX:
        raise ApplicationError(f"Image dimensions ({width}x{height}) exceed the maximum allowed ({MAX_IMAGE_DIMENSION_PX}px).")
    return width, height


def extension_for_mime_type(mime_type, mime_map):
    """The FIRST extension `constants.py` lists for this mime type —
    used to build a storage key server-side; the ORIGINAL filename's own
    extension is never trusted for this (spec section 26)."""
    extensions = mime_map.get(mime_type)
    if not extensions:
        raise ApplicationError(f"No known extension for mime type '{mime_type}'.")
    return extensions[0]

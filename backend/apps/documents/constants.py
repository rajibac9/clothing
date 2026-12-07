"""
Allowlists and file-signature ("magic bytes") tables — spec sections
19-23. Every limit here is READ from Django settings (configurable per
deployment, spec section 21), never a bare literal duplicated across
this app.

WHY AN ALLOWLIST, NEVER A BLOCKLIST (spec section 22): "allow these N
known-safe types" is the only approach that can never be bypassed by a
new, unanticipated dangerous format — a blocklist can only ever react to
threats someone already thought of.
"""

from django.conf import settings

IMAGE_MIME_TYPES = {
    "image/jpeg": [".jpg", ".jpeg"],
    "image/png": [".png"],
    "image/webp": [".webp"],
    "image/gif": [".gif"],  # spec section 20 — "optionally, only if required"; kept for animated product badges/GIFs
}

DOCUMENT_MIME_TYPES = {
    "application/pdf": [".pdf"],
    "text/csv": [".csv"],
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
    **IMAGE_MIME_TYPES,
}

# spec section 23 — never trust Content-Type/extension alone. A short
# prefix of real bytes that MUST appear at the start of a genuine file of
# that type. `None` means "no reliable fixed-offset magic number" (CSV is
# plain text; DOCX/XLSX are themselves ZIP containers, checked via the
# shared ZIP signature below instead of the whole MIME map).
FILE_SIGNATURES = {
    "image/jpeg": [b"\xff\xd8\xff"],
    "image/png": [b"\x89PNG\r\n\x1a\n"],
    "image/webp": [b"RIFF"],  # bytes 8-11 are "WEBP" — checked specially, see validators.py
    "image/gif": [b"GIF87a", b"GIF89a"],
    "application/pdf": [b"%PDF-"],
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [b"PK\x03\x04"],
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [b"PK\x03\x04"],
}

MAX_PRODUCT_IMAGE_SIZE = settings.MAX_PRODUCT_IMAGE_SIZE
MAX_DOCUMENT_FILE_SIZE = settings.MAX_DOCUMENT_FILE_SIZE
MAX_GENERATED_DOCUMENT_SIZE = settings.MAX_GENERATED_DOCUMENT_SIZE

# spec section 19 — real dimension sanity bounds (not a business rule,
# just a guard against a decompression-bomb-style absurd image).
MAX_IMAGE_DIMENSION_PX = 8000

THUMBNAIL_SIZE = (300, 300)

CHECKSUM_ALGORITHM = "sha256"  # spec section 28

# spec section 76 — how large a single read chunk is when hashing/
# streaming a file, so a large upload is never loaded fully into memory.
CHUNK_SIZE = 1024 * 1024

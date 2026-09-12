"""
Storage abstraction (spec sections 3, 25-27). Nothing outside this
module ever imports `django.core.files.storage` or touches a real
filesystem/bucket path directly — `services.py` only ever calls
`get_storage_backend(visibility).upload/download/delete/exists()`.

TWO ROOTS, NEVER ONE (spec sections 31-34 — the load-bearing security
decision of this whole phase):

    PRIVATE_STORAGE_ROOT   Every business document (invoices, receipts,
                           supplier/customer/employee files, ...).
                           NEVER wired into urlpatterns anywhere in this
                           project (see config/urls.py's own comment) —
                           the ONLY way bytes leave it is `views.py`
                           streaming an authenticated `FileResponse`.

    PUBLIC_MEDIA_ROOT      Public product media only, served directly
                           under `PUBLIC_MEDIA_URL` (dev: `static()` in
                           config/urls.py; production: a real webserver/
                           CDN in front of the same root, or an S3/R2
                           bucket once a second backend class exists).

A `File.storage_key` is ALWAYS a server-generated, tenant-scoped path —
never a user-supplied filename (spec sections 26-27, 66): `tenant/<tenant
public_id>/<uuid4>.<ext>`. Path traversal is structurally impossible
because no path SEGMENT is ever built from user input — the extension is
looked up from `constants.py`'s own allowlist by validated MIME type, not
copied from the original filename.
"""

import os
import uuid
from abc import ABC, abstractmethod

from django.conf import settings
from django.core.files.storage import FileSystemStorage

from .choices import StorageProvider, StorageVisibility


class StorageBackend(ABC):
    @abstractmethod
    def generate_key(self, *, tenant_public_id, extension):
        raise NotImplementedError

    @abstractmethod
    def upload(self, *, key, content):
        """`content` is a file-like object opened for binary reading."""
        raise NotImplementedError

    @abstractmethod
    def open(self, *, key):
        """Returns a file-like object opened for binary reading."""
        raise NotImplementedError

    @abstractmethod
    def delete(self, *, key):
        raise NotImplementedError

    @abstractmethod
    def exists(self, *, key):
        raise NotImplementedError

    @abstractmethod
    def size(self, *, key):
        raise NotImplementedError


class LocalStorageBackend(StorageBackend):
    """Wraps a plain `FileSystemStorage` rooted at `root` — the ONLY
    class in this app that constructs one. `root` is `PRIVATE_STORAGE_ROOT`
    or `PUBLIC_MEDIA_ROOT` depending on which registry entry below is
    asked for; a caller never picks a root directly."""

    def __init__(self, root):
        self._fs = FileSystemStorage(location=str(root))

    def generate_key(self, *, tenant_public_id, extension):
        extension = extension.lstrip(".")
        return f"tenant/{tenant_public_id}/{uuid.uuid4().hex}.{extension}" if extension else f"tenant/{tenant_public_id}/{uuid.uuid4().hex}"

    def upload(self, *, key, content):
        if self._fs.exists(key):
            # A UUID-based key colliding is astronomically unlikely (spec
            # section 27) — treat it as a hard error rather than silently
            # overwriting another file, which a raw-filename-based scheme
            # could not have guaranteed either way.
            raise FileExistsError(f"Storage key already exists: {key}")
        self._fs.save(key, content)
        return key

    def open(self, *, key):
        return self._fs.open(key, "rb")

    def delete(self, *, key):
        if self._fs.exists(key):
            self._fs.delete(key)

    def exists(self, *, key):
        return self._fs.exists(key)

    def size(self, *, key):
        return self._fs.size(key)


_BACKENDS = {}


def _build_backend(provider, visibility):
    if provider != StorageProvider.LOCAL:
        raise NotImplementedError(
            f"Storage provider '{provider}' is not implemented yet — only LOCAL exists this phase "
            "(spec section 25: prepared for, not built, S3/R2)."
        )
    root = settings.PRIVATE_STORAGE_ROOT if visibility == StorageVisibility.PRIVATE else settings.PUBLIC_MEDIA_ROOT
    os.makedirs(root, exist_ok=True)
    return LocalStorageBackend(root)


def get_storage_backend(visibility, provider=StorageProvider.LOCAL):
    """Cached per (provider, visibility) pair — a `FileSystemStorage`
    instance is cheap but there is no reason to rebuild one per call."""
    cache_key = (provider, visibility)
    if cache_key not in _BACKENDS:
        _BACKENDS[cache_key] = _build_backend(provider, visibility)
    return _BACKENDS[cache_key]

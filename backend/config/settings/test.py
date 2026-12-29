"""
Settings used when running the test suite (pytest and `manage.py test`
both point here — see pytest.ini and the DJANGO_SETTINGS_MODULE it sets).

Everything else inherits from development.py; the only change is the
password hasher. Django's default (PBKDF2) is deliberately expensive —
correct for real logins, wasteful when a test suite creates dozens of
users just to authenticate as them. MD5PasswordHasher is never used
outside of tests: it explicitly is not in this list for development.py
or production.py.
"""

from .development import *  # noqa: F401,F403

PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.MD5PasswordHasher",
]

# A developer's real courier keys in .env must never be used by a test.
COURIERS_LIVE = False
PICKNDROP_API_KEY = PICKNDROP_API_SECRET = NCM_API_TOKEN = ""
PICKNDROP_BASE_URL = NCM_BASE_URL = "https://courier.invalid"

FONEPAY_ACCOUNTS = {}
FONEPAY_BASE_URL = "https://fonepay.invalid"

# In-memory backend: emails are appended to django.core.mail.outbox
# instead of printed or actually sent, so tests can assert on them.
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

# Phase 23 (apps.documents) — real files ARE written to disk during tests
# (storage isn't part of the DB transaction Django's TestCase rolls
# back), so tests get their OWN throwaway directory rather than writing
# into the project's real `mediafiles/`/`private_media/` — removed
# automatically by the OS's temp-file housekeeping, never committed.
import tempfile as _tempfile  # noqa: E402

_TEST_STORAGE_ROOT = _tempfile.mkdtemp(prefix="erpfornepal_test_storage_")
PUBLIC_MEDIA_ROOT = _TEST_STORAGE_ROOT + "/public"
PRIVATE_STORAGE_ROOT = _TEST_STORAGE_ROOT + "/private"

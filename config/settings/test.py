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

# In-memory backend: emails are appended to django.core.mail.outbox
# instead of printed or actually sent, so tests can assert on them.
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

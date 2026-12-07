"""
Production settings.

Stricter than development on every security-relevant axis. This module
assumes it is running behind TLS (directly or via a reverse proxy/load
balancer that terminates HTTPS and forwards the original protocol).
"""

from .base import *  # noqa: F401,F403
from .base import MIDDLEWARE, REST_FRAMEWORK, STORAGES, env

DEBUG = False

# WhiteNoise serves static files directly from the app process — no
# separate web server/CDN required to run this in production. Must sit
# right after SecurityMiddleware and before anything that can produce a
# response (WhiteNoise's own docs require this ordering).
MIDDLEWARE = [
    MIDDLEWARE[0],
    "whitenoise.middleware.WhiteNoiseMiddleware",
    *MIDDLEWARE[1:],
]

STORAGES = {
    **STORAGES,
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}

# No default here: production must always be told explicitly which hosts
# it's allowed to serve. An empty list fails closed (Django rejects every
# request with a 400) rather than silently accepting any Host header.
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=[])

# Production API responses are JSON only — no browsable HTML API.
REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
}

# ---------------------------------------------------------------------------
# Transport security
# ---------------------------------------------------------------------------
# Assumes TLS termination in front of Django (load balancer / reverse
# proxy). SECURE_PROXY_SSL_HEADER only takes effect once that proxy is
# actually configured to set X-Forwarded-Proto, so it's read from the
# environment rather than assumed.
SECURE_SSL_REDIRECT = env.bool("DJANGO_SECURE_SSL_REDIRECT", default=True)
if env.bool("DJANGO_USE_X_FORWARDED_PROTO", default=True):
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True

# HSTS: tell browsers to only ever speak HTTPS to this host. Ramp this up
# in real deployments (start low, raise once HTTPS is confirmed stable,
# then consider preload) — one year is the eventual target, not day one.
SECURE_HSTS_SECONDS = env.int("DJANGO_HSTS_SECONDS", default=60 * 60 * 24 * 7)  # 7 days
SECURE_HSTS_INCLUDE_SUBDOMAINS = env.bool("DJANGO_HSTS_INCLUDE_SUBDOMAINS", default=True)
SECURE_HSTS_PRELOAD = env.bool("DJANGO_HSTS_PRELOAD", default=False)

# ---------------------------------------------------------------------------
# CORS — no wildcard, ever
# ---------------------------------------------------------------------------
CORS_ALLOWED_ORIGINS = env.list("CORS_ALLOWED_ORIGINS", default=[])
CORS_ALLOW_ALL_ORIGINS = False

# ---------------------------------------------------------------------------
# Email
# ---------------------------------------------------------------------------
# base.py defaults EMAIL_BACKEND to the console backend so a forgotten
# env var never breaks local dev; that default is wrong for production
# (verification/reset emails would just print to the server log instead
# of sending). Default to real SMTP here instead — still overridable via
# EMAIL_BACKEND if a provider needs a different backend (e.g. an API-based
# email service's Django backend).
EMAIL_BACKEND = env("EMAIL_BACKEND", default="django.core.mail.backends.smtp.EmailBackend")

# ---------------------------------------------------------------------------
# Admin hardening
# ---------------------------------------------------------------------------
# No business data lives behind /admin/ yet, but keep production
# configuration honest: nothing here should assume DEBUG is on.

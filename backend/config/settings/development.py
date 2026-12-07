"""
Development settings.

Optimised for local developer productivity. Nothing here should ever be
imported by production — `production.py` also starts from `base.py`, not
from this file.
"""

from .base import *  # noqa: F401,F403
from .base import MIDDLEWARE, REST_FRAMEWORK, env

DEBUG = env.bool("DJANGO_DEBUG", default=True)

# Convenient for running the dev server against `localhost`/`127.0.0.1`
# without forcing every developer to set DJANGO_ALLOWED_HOSTS.
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])

# The browsable API is a development-only convenience (it renders HTML,
# which we never want in production API responses).
REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
        "rest_framework.renderers.BrowsableAPIRenderer",
    ],
}

# django-debug-toolbar: local only, and only for browsers on the machine
# running the server.
INSTALLED_APPS += ["debug_toolbar"]
MIDDLEWARE = ["debug_toolbar.middleware.DebugToolbarMiddleware", *MIDDLEWARE]
INTERNAL_IPS = ["127.0.0.1"]

# Relaxed cookie/transport security so HTTP (non-TLS) localhost works.
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
SECURE_SSL_REDIRECT = False

# Verbose SQL/debug logging is genuinely useful locally; still never logs
# request bodies or secrets.
LOGGING["loggers"]["django"]["level"] = env("DJANGO_LOG_LEVEL", default="DEBUG")

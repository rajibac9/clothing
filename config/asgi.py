"""
ASGI config for the ERPFORNEPAL project.

Exposes the ASGI callable as a module-level variable named ``application``.
Not actively used in Phase 01 (the app is served over WSGI/gunicorn); kept
so async support (e.g. websockets for future real-time notifications) is a
config change, not a restructure.
"""

import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.production")

application = get_asgi_application()

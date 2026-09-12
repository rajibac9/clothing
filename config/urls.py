"""
Root URL configuration.

Everything the API exposes lives under /api/<version>/. Django admin is
kept at the root for operator convenience. No business routes are
registered here yet — future phases add their app's URLs under
config/api/v1/urls.py as they're built.
"""

from django.conf import settings
from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("config.api.urls")),
]

if settings.DEBUG:
    import debug_toolbar

    urlpatterns += [
        path("__debug__/", include(debug_toolbar.urls)),
    ]

# PUBLIC product media only (apps.documents, Phase 23) — served directly
# in development the same way Django serves any other MEDIA_ROOT.
# Production serves PUBLIC_MEDIA_URL via a real webserver/CDN in front of
# PUBLIC_MEDIA_ROOT (or an S3/R2 bucket once apps.documents.storage grows
# a second backend) rather than through Django itself. PRIVATE_STORAGE_ROOT
# (invoices, receipts, every other business document) is deliberately
# NEVER given a URL pattern anywhere in this project — see
# apps/documents/storage.py's own module docstring.
if settings.DEBUG:
    from django.conf.urls.static import static

    urlpatterns += static(settings.PUBLIC_MEDIA_URL, document_root=settings.PUBLIC_MEDIA_ROOT)

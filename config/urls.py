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

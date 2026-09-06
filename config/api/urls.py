"""
API root — dispatches to versioned sub-APIs.

Adding a new API version later (v2) means adding one more `path()` entry
here, without touching v1's routes.
"""

from django.urls import include, path

urlpatterns = [
    path("v1/", include("config.api.v1.urls")),
]

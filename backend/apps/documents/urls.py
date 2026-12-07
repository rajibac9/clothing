from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import AttachmentDetailView, AttachmentListCreateView, DocumentViewSet, GenerateDocumentView, StorageUsageView

router = SimpleRouter()
router.register("documents", DocumentViewSet, basename="document")

urlpatterns = [
    # Registered BEFORE the router include, mirroring every prior phase's
    # own "static path before router" ordering.
    path("documents/generate/", GenerateDocumentView.as_view(), name="document-generate"),
    path("documents/storage-usage/", StorageUsageView.as_view(), name="document-storage-usage"),
    path("attachments/", AttachmentListCreateView.as_view(), name="attachment-list-create"),
    path("attachments/<int:attachment_id>/", AttachmentDetailView.as_view(), name="attachment-detail"),
    path("", include(router.urls)),
]

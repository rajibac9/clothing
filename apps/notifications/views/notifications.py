"""
    GET   /api/v1/notifications/                    ?is_read= ?status= ?severity= ?type= ?entity_type= ?alerts_only= ?date_from= ?date_to=
    GET   /api/v1/notifications/{id}/
    GET   /api/v1/notifications/unread-count/
    POST  /api/v1/notifications/{id}/read/
    POST  /api/v1/notifications/read-all/
    POST  /api/v1/notifications/{id}/dismiss/
    POST  /api/v1/notifications/{id}/acknowledge/
    POST  /api/v1/notifications/{id}/resolve/       (aliased at /api/v1/alerts/{id}/resolve/ — see urls.py)

SELF-SCOPED, NO EXTRA RBAC PERMISSION (a deliberate, documented design
choice — see docs/notifications/NOTIFICATION_ARCHITECTURE.md): a
notification's very existence already IS its own authorization — it was
created because THIS recipient, in THIS tenant, qualified for it at
dispatch time (see `services.emit_event`). Requiring a further RBAC
permission just to read your own mailbox would be backwards, the same
reasoning `apps.accounts`'s own password-change endpoint already
follows (`IsAuthenticated` only, no granular permission). Every queryset
below is filtered to `recipient=request.user` in addition to
`tenant=request.tenant` — Development Rule 12's tenant-isolation
discipline, doubled with the same isolation for who a row belongs to.
"""

from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from .. import services
from ..filters import apply_notification_filters
from ..models import Notification
from ..serializers import NotificationSerializer


class NotificationViewSet(SuccessEnvelopeMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = NotificationSerializer
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    permission_classes = [IsAuthenticated, HasTenantContext]

    def get_queryset(self):
        queryset = Notification.objects.filter(tenant=self.request.tenant, recipient=self.request.user)
        return apply_notification_filters(queryset, self.request.query_params)

    @action(detail=False, methods=["get"], url_path="unread-count")
    def unread_count(self, request):
        count = services.get_unread_count(tenant=request.tenant, user=request.user)
        return Response({"count": count})

    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        updated = services.mark_all_read(tenant=request.tenant, user=request.user)
        return Response({"message": f"{updated} notification(s) marked as read."})

    @action(detail=True, methods=["post"])
    def read(self, request, public_id=None):
        notification = self.get_object()
        services.mark_read(notification=notification)
        return Response(NotificationSerializer(notification).data)

    @action(detail=True, methods=["post"])
    def dismiss(self, request, public_id=None):
        notification = self.get_object()
        services.dismiss(notification=notification, user=request.user)
        return Response(NotificationSerializer(notification).data)

    @action(detail=True, methods=["post"])
    def acknowledge(self, request, public_id=None):
        notification = self.get_object()
        services.acknowledge(notification=notification, user=request.user)
        return Response(NotificationSerializer(notification).data)

    @action(detail=True, methods=["post"])
    def resolve(self, request, public_id=None):
        notification = self.get_object()
        services.resolve(notification=notification, user=request.user)
        return Response(NotificationSerializer(notification).data)

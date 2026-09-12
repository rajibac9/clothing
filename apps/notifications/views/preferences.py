"""
    GET/PATCH  /api/v1/notifications/settings/
    GET        /api/v1/notifications/preferences/
    PUT        /api/v1/notifications/preferences/{notification_type}/

Self-scoped, same reasoning as `notifications.py` — a user configuring
their OWN notification preferences needs no RBAC permission beyond
being an authenticated tenant member. `CRITICAL_TYPES` may still be
saved with email/push toggled off, but the API never lets a client turn
off their in-app copy — `services.get_effective_channels` enforces this
at dispatch time regardless of what's stored here, so there's nothing to
additionally reject at write time either.
"""

from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..choices import NotificationType
from ..models import NotificationTypePreference
from ..serializers import NotificationSettingsSerializer, NotificationTypePreferenceSerializer
from ..services import get_or_create_settings


class NotificationPreferencesView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext]

    def get(self, request):
        settings_row = get_or_create_settings(tenant=request.tenant, user=request.user)
        type_prefs = NotificationTypePreference.objects.filter(tenant=request.tenant, user=request.user)
        return Response(
            {
                "settings": NotificationSettingsSerializer(settings_row).data,
                "type_preferences": NotificationTypePreferenceSerializer(type_prefs, many=True).data,
            }
        )

    def patch(self, request):
        settings_row = get_or_create_settings(tenant=request.tenant, user=request.user)
        serializer = NotificationSettingsSerializer(settings_row, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class NotificationTypePreferenceView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext]

    def put(self, request, notification_type):
        if notification_type not in NotificationType.values:
            raise ValidationError({"notification_type": "Unknown notification type."})
        pref, _ = NotificationTypePreference.objects.get_or_create(
            tenant=request.tenant, user=request.user, notification_type=notification_type
        )
        serializer = NotificationTypePreferenceSerializer(pref, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

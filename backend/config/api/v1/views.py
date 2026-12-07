"""
Platform-level API views for v1.

Only the health check lives here in Phase 01. Business-module views belong
in their own app under apps/, not here.
"""

from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthCheckView(APIView):
    """
    GET /api/v1/health/

    Liveness check: confirms the Django application is up and able to
    handle requests. Deliberately independent of authentication (an
    unauthenticated caller — a load balancer, an uptime monitor — must be
    able to hit this) and deliberately minimal: it reports no database
    connection state, no versions, no infrastructure detail. A deeper
    readiness probe (DB/cache connectivity) can be added later as a
    separate endpoint if the deployment needs one, kept equally careful
    about what it reveals.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, *args, **kwargs):
        return Response({"status": "ok"})

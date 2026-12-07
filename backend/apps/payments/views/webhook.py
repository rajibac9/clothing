"""
    POST /api/v1/payments/webhooks/<provider_code>/

Unauthenticated by necessity — a payment provider calling this back has
no ERPFORNEPAL JWT — so the ONLY thing standing between this endpoint
and an attacker is `verify_webhook_signature()`. `MockPaymentProviderAdapter`
(the only adapter Phase 14 ships) deliberately always returns `False`
(see `providers/mock.py`'s own docstring) rather than fabricating
plausible-looking-but-fake signature logic, so this endpoint can only
ever reject in Phase 14 — it exists as the correctly-shaped scaffold a
future real provider integration wires a genuine HMAC/signature check
into, not as a working webhook yet.
"""

import logging

from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from ..providers.mock import get_provider_adapter

logger = logging.getLogger("erpfornepal.payments")


class PaymentWebhookView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, provider_code=None):
        adapter = get_provider_adapter(None)
        is_valid = adapter.verify_webhook_signature(request=request)
        if not is_valid:
            logger.warning("payments.webhook_rejected", extra={"provider_code": provider_code})
            return Response({"success": False, "message": "Invalid webhook signature."}, status=400)

        # Unreachable with the mock adapter today — kept as the shape a
        # real provider's event handling will fill in (look up the
        # PaymentTransaction by provider_transaction_id and call
        # mark_transaction_success/mark_transaction_failed accordingly).
        return Response({"success": True, "message": "Webhook accepted."}, status=200)

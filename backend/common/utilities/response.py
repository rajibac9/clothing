"""
Consistent success-response envelope.

Pairs with common.exceptions.handlers.custom_exception_handler, which
builds the matching error envelope. Business views (from later phases)
should return APIResponse.success(...) instead of a bare
rest_framework.response.Response so every endpoint's success shape is
predictable for frontend clients (ERP UI, POS, e-commerce, mobile).

Kept intentionally small — one helper, two obvious call shapes. This is
not a general-purpose framework and shouldn't grow into one.
"""

from rest_framework.response import Response
from rest_framework import status as http_status


class APIResponse:
    """Factory for the platform's standard success response shape."""

    @staticmethod
    def success(data=None, message="", status=http_status.HTTP_200_OK, **extra):
        """
        Build a successful response:

            {
                "success": true,
                "message": "...",
                "data": ...
            }

        `extra` is merged in for occasional additive fields (e.g.
        pagination metadata) without breaking the base shape.
        """
        payload = {
            "success": True,
            "message": message,
            "data": data,
        }
        payload.update(extra)
        return Response(payload, status=status)

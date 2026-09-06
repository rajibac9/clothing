"""
Centralized DRF exception handling.

Every API error — validation failure, 404, permission denial, throttling,
or an unhandled server exception — passes through here and comes out in
one consistent shape:

    {
        "success": false,
        "message": "Human-readable summary.",
        "errors": {"field": ["This field is required."]}
    }

`errors` is omitted when there's nothing field-specific to report (e.g. a
plain 404 or 500) rather than sent as an empty object, so clients can
reliably check `"errors" in response` to decide whether to render
field-level messages.

Unhandled exceptions (anything DRF's default handler doesn't recognise —
a bug, a database error, etc.) are logged with the full traceback
server-side and returned to the client as a generic, safe 500. The client
never sees a traceback, a file path, or a database error message.
"""

import logging

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404
from rest_framework import status
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger("erpfornepal")

GENERIC_SERVER_ERROR_MESSAGE = "An unexpected error occurred. Please try again later."


def _extract_message_and_errors(response_data):
    """
    Split DRF's default error payload into a top-level `message` plus an
    optional `errors` dict, without assuming a particular exception shape.
    """
    if isinstance(response_data, dict):
        # ValidationError from a serializer: {"field": [...], ...} or
        # {"non_field_errors": [...]}.
        non_field = response_data.get("non_field_errors") or response_data.get("detail")
        if non_field:
            message = non_field[0] if isinstance(non_field, list) else str(non_field)
        else:
            message = "Validation failed."

        errors = {k: v for k, v in response_data.items() if k not in ("detail",)}
        return str(message), (errors or None)

    if isinstance(response_data, list) and response_data:
        return str(response_data[0]), None

    return str(response_data), None


def custom_exception_handler(exc, context):
    """DRF EXCEPTION_HANDLER entry point (see REST_FRAMEWORK settings)."""

    # A model's full_clean() (called by service-layer code, e.g.
    # TenantService.create_tenant) raises Django's own ValidationError,
    # not DRF's. Without this, it would fall through to the generic
    # unhandled-exception branch below and come back as an opaque 500
    # instead of the 400-with-field-errors it actually is.
    if isinstance(exc, DjangoValidationError):
        exc = DRFValidationError(exc.message_dict if hasattr(exc, "message_dict") else exc.messages)

    # Django's Http404 / PermissionDenied aren't APIExceptions; let DRF's
    # default handler normalise them first.
    response = drf_exception_handler(exc, context)

    if response is not None:
        message, errors = _extract_message_and_errors(response.data)
        payload = {"success": False, "message": message}
        if errors:
            payload["errors"] = errors
        response.data = payload
        return response

    # Anything reaching this point is an exception DRF doesn't know how to
    # handle — a genuine bug or infrastructure failure. Log it in full
    # server-side; never surface internals to the client.
    request = context.get("request")
    logger.error(
        "Unhandled exception on %s %s",
        getattr(request, "method", "?"),
        getattr(request, "path", "?"),
        exc_info=exc,
    )

    if isinstance(exc, Http404):
        return Response(
            {"success": False, "message": "Not found."},
            status=status.HTTP_404_NOT_FOUND,
        )

    detail = str(exc) if settings.DEBUG else GENERIC_SERVER_ERROR_MESSAGE
    return Response(
        {"success": False, "message": detail},
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )

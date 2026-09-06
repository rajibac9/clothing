"""
Base application exception.

Later phases raise ApplicationError (or a subclass) for expected business
failures — e.g. "insufficient stock", "duplicate SKU" — so the exception
handler can present them the same way it presents any other API error,
with a message safe to show a client. Business apps define their own
subclasses close to their domain; this module only holds the shared base.
"""

from rest_framework import status
from rest_framework.exceptions import APIException


class ApplicationError(APIException):
    """Base class for deliberate, expected application-level errors."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "An application error occurred."
    default_code = "application_error"

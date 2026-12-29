"""Errors the website reacts to by code, not by wording."""

from rest_framework import status

from common.exceptions.exceptions import ApplicationError


class StorefrontError(ApplicationError):
    """`code` is stable and lands in `errors.code`; `message` may be reworded."""

    def __init__(self, message, *, code, status_code=status.HTTP_400_BAD_REQUEST):
        super().__init__({"detail": message, "code": code})
        self.status_code = status_code
        self.reason = code

"""
How the website's server proves which shop it is.

    Authorization: StoreKey <key_id>:<secret>
    X-Store-Domain: www.shop.com.np

Only the site's own server holds the key; a shopper's browser never sees it.
Every failure gives the same answer, so nobody can probe which shops exist.
"""

import hashlib
import hmac
from datetime import timedelta

from django.contrib.auth.models import AnonymousUser
from django.utils import timezone
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import BasePermission

from apps.settings.models import StoreAPICredential

KEYWORD = b"storekey"
REFUSED = "Invalid store credentials."
# A key that doesn't exist takes as long to refuse as one that does.
NO_HASH = hashlib.sha256(b"").hexdigest()


class StoreKeyAuthentication(BaseAuthentication):
    def authenticate(self, request):
        scheme, _, value = get_authorization_header(request).partition(b" ")
        if scheme.lower() != KEYWORD:
            return None
        key_id, _, secret = value.strip().decode("latin-1").partition(":")
        domain = request.headers.get("X-Store-Domain", "").strip().lower()

        credential = (
            StoreAPICredential.objects.select_related("store__business__tenant").filter(key_id=key_id[:40], is_active=True).first()
            if "\x00" not in key_id
            else None
        )
        given = hashlib.sha256(secret.encode()).hexdigest()
        genuine = hmac.compare_digest(given, credential.secret_hash if credential else NO_HASH)
        if not (genuine and credential):
            raise AuthenticationFailed(REFUSED)
        store = credential.store
        if not store.is_active or store.domain.lower() != domain or not store.business.tenant.is_accessible:
            raise AuthenticationFailed(REFUSED)

        now = timezone.now()
        if credential.last_used_at is None or now - credential.last_used_at > timedelta(hours=1):
            StoreAPICredential.objects.filter(pk=credential.pk).update(last_used_at=now)
        return AnonymousUser(), credential

    def authenticate_header(self, request):
        return "StoreKey"


class IsStore(BasePermission):
    """The caller proved it is a shop's website; `request.auth.store` is the shop."""

    message = REFUSED

    def has_permission(self, request, view):
        return isinstance(request.auth, StoreAPICredential)

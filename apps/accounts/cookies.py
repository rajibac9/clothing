"""
Refresh-token cookie handling.

TRANSPORT DECISION (Phase 03 spec section 38): the access token is
returned in the JSON response body — short-lived, meant to be held in
memory and sent as `Authorization: Bearer <token>`, never persisted by
the frontend. The refresh token is set as an HttpOnly cookie and is
NEVER included in any JSON response body.

Why: a refresh token is long-lived and, if stolen, is a standing
capability to mint new access tokens indefinitely (until revoked). The
spec explicitly warns against defaulting to localStorage "because it's
easy" — anything JS-readable (including a plain JS variable that gets
serialized into localStorage by frontend code) is exposed to any XSS on
the page. An HttpOnly cookie is never readable by JavaScript at all, so
an XSS payload can still ride the cookie to make a same-origin refresh
request, but can't exfiltrate the token value itself.

The cookie is scoped to `path="/api/v1/auth/"` — the only endpoints that
ever need to read it (refresh, logout) — so it isn't attached to every
other API request for no reason. `secure` mirrors
`settings.SESSION_COOKIE_SECURE` (already correctly False in dev / True
in production from Phase 01) rather than introducing a second setting
that could drift out of sync with it. `SameSite=Lax` blocks the cookie
from being sent on cross-site POST requests (the actual CSRF vector for
this cookie, since both endpoints it's used on are POSTs), without the
first-party-redirect breakage `Strict` can cause.
"""

from django.conf import settings

REFRESH_COOKIE_NAME = "erp_refresh_token"
REFRESH_COOKIE_PATH = "/api/v1/auth/"


def set_refresh_cookie(response, refresh_token_str):
    response.set_cookie(
        REFRESH_COOKIE_NAME,
        refresh_token_str,
        max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        httponly=True,
        secure=settings.SESSION_COOKIE_SECURE,
        samesite="Lax",
        path=REFRESH_COOKIE_PATH,
    )


def clear_refresh_cookie(response):
    response.delete_cookie(REFRESH_COOKIE_NAME, path=REFRESH_COOKIE_PATH)


def get_refresh_cookie(request):
    return request.COOKIES.get(REFRESH_COOKIE_NAME)

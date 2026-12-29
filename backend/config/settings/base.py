"""
Base Django settings for the ERPFORNEPAL platform.

Shared by every environment. `development.py` and `production.py` import
everything from here with `from .base import *` and only override what
genuinely differs between environments.

Nothing environment-specific (DEBUG behaviour, allowed hosts, cookie
security, etc.) should be hard-coded here as a fixed value — read it from
the environment instead so the same codebase behaves correctly in dev,
staging, and production.
"""

from datetime import timedelta
from pathlib import Path

import environ
from corsheaders.defaults import default_headers

# -----------------------------------------------------------------------
# Paths
# -----------------------------------------------------------------------
# config/settings/base.py -> config/settings -> config -> <project root>
BASE_DIR = Path(__file__).resolve().parent.parent.parent

# -----------------------------------------------------------------------
# Environment variables
# -----------------------------------------------------------------------
env = environ.Env()

# Read .env from the project root if present. In real deployments (Docker,
# a PaaS, systemd) environment variables are usually injected directly and
# no .env file needs to exist on disk — that's fine, this call is a no-op
# then.
env_file = BASE_DIR / ".env"
if env_file.exists():
    environ.Env.read_env(str(env_file))

# -----------------------------------------------------------------------
# Core
# -----------------------------------------------------------------------
# No hard-coded fallback secret: an insecure default has a way of quietly
# surviving into a real deployment. Every environment must set this itself.
SECRET_KEY = env("DJANGO_SECRET_KEY")

# Environments must opt into DEBUG explicitly. Defaulting to False means a
# missing environment variable fails safe (no debug/tracebacks leaking).
DEBUG = env.bool("DJANGO_DEBUG", default=False)

ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=[])

# -----------------------------------------------------------------------
# Applications
# -----------------------------------------------------------------------
DJANGO_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]

THIRD_PARTY_APPS = [
    "rest_framework",
    "corsheaders",
    "rest_framework_simplejwt.token_blacklist",
]

# Business/domain apps live under `apps/`, appended here as later phases
# introduce them. `accounts` is listed before `tenants` for readability
# only — Django resolves the AUTH_USER_MODEL swappable dependency from
# each migration's own declared `dependencies`, not from INSTALLED_APPS
# order.
LOCAL_APPS = [
    "apps.accounts",
    "apps.tenants",
    "apps.roles",
    "apps.businesses",
    "apps.branches",
    "apps.warehouses",
    "apps.products",
    "apps.inventory",
    "apps.suppliers",
    "apps.purchasing",
    "apps.customers",
    "apps.sales",
    "apps.pos",
    "apps.payments",
    "apps.returns",
    "apps.expenses",
    "apps.accounting",
    "apps.employees",
    "apps.promotions",
    "apps.loyalty",
    "apps.reports",
    "apps.notifications",
    "apps.documents",
    "apps.settings",
    "apps.storefront",
    "apps.shipping",
    "apps.platform_admin",
]

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

# -----------------------------------------------------------------------
# Custom user model
# -----------------------------------------------------------------------
# Set from Phase 03 onward. This MUST be decided before an app's first
# `migrate` ever runs against real data — swapping it afterward means
# resetting migration history, which is only safe when (as here) no real
# user data exists yet. Every FK to the user model elsewhere in this
# project uses `settings.AUTH_USER_MODEL` / `get_user_model()`, never a
# hardcoded `"auth.User"`, specifically so this stays swappable for as
# long as possible.
AUTH_USER_MODEL = "accounts.User"

# -----------------------------------------------------------------------
# Middleware
# -----------------------------------------------------------------------
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    # WhiteNoiseMiddleware is added in production.py only — it ships in
    # requirements/production.txt, not base.txt, since Django's own
    # runserver already serves static files fine in development.
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# -----------------------------------------------------------------------
# Database
# -----------------------------------------------------------------------
# PostgreSQL only, by explicit project requirement. No SQLite fallback —
# an environment with missing DB configuration should fail loudly at
# startup rather than silently running against a local SQLite file that
# behaves differently from production.
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": env("POSTGRES_DB"),
        "USER": env("POSTGRES_USER"),
        "PASSWORD": env("POSTGRES_PASSWORD"),
        "HOST": env("POSTGRES_HOST", default="localhost"),
        "PORT": env("POSTGRES_PORT", default="5432"),
        # Reuses a connection for this many seconds instead of reopening one
        # per request. Safe default for both dev and prod; 0 disables it.
        "CONN_MAX_AGE": env.int("POSTGRES_CONN_MAX_AGE", default=60),
    }
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# -----------------------------------------------------------------------
# Password validation
# -----------------------------------------------------------------------
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# -----------------------------------------------------------------------
# Internationalization
# -----------------------------------------------------------------------
# The platform's first deployment is Nepal, but the architecture must not
# assume it. Locale/timezone/currency are environment-configurable so a
# future business in another country is a configuration change, not a
# code change. USE_TZ=True means Django stores UTC internally regardless
# of TIME_ZONE and converts on the way out — the correct default for any
# system that may one day span timezones.
LANGUAGE_CODE = env("DJANGO_LANGUAGE_CODE", default="en-us")
TIME_ZONE = env("DJANGO_TIME_ZONE", default="UTC")
USE_I18N = True
USE_TZ = True

# -----------------------------------------------------------------------
# Static & media files
# -----------------------------------------------------------------------
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "mediafiles"

STORAGES = {
    "default": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
    },
    # Overridden in production.py to use WhiteNoise's compressed, hashed
    # storage. Left as Django's plain static storage here since
    # requirements/base.txt (used everywhere, including this dev/test
    # setup) doesn't install whitenoise — only production.txt does.
    "staticfiles": {
        "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage",
    },
}

# -----------------------------------------------------------------------
# Document & file storage (Phase 23 — apps.documents)
# -----------------------------------------------------------------------
# TWO separate roots, never one — this is the load-bearing security
# decision for this phase (spec sections 31-34): PUBLIC_MEDIA_ROOT (under
# MEDIA_URL, served directly — Phase 01's already-existing MEDIA_ROOT,
# repurposed here for its first real use) holds ONLY public product
# media; PRIVATE_STORAGE_ROOT holds every business document (invoices,
# receipts, supplier/customer/employee files, expense receipts, ...) and
# is NEVER wired into urlpatterns or STATIC/MEDIA serving at all — the
# only way bytes ever leave it is `apps.documents.views` streaming a
# `FileResponse` after authentication + RBAC + tenant/object checks
# (spec section 30). Neither root is inside STATIC_ROOT, so nothing an
# attacker uploads can ever be served as an executable static asset
# (spec section 24).
PUBLIC_MEDIA_ROOT = MEDIA_ROOT
PUBLIC_MEDIA_URL = MEDIA_URL
PRIVATE_STORAGE_ROOT = Path(env("PRIVATE_STORAGE_ROOT", default=str(BASE_DIR / "private_media")))

# Upload limits (spec section 21 — configurable, never hard-coded huge).
# All in bytes.
MAX_PRODUCT_IMAGE_SIZE = env.int("MAX_PRODUCT_IMAGE_SIZE_MB", default=5) * 1024 * 1024
MAX_DOCUMENT_FILE_SIZE = env.int("MAX_DOCUMENT_FILE_SIZE_MB", default=15) * 1024 * 1024
MAX_GENERATED_DOCUMENT_SIZE = env.int("MAX_GENERATED_DOCUMENT_SIZE_MB", default=10) * 1024 * 1024

# Tenant storage quota (spec section 64 — configurable per deployment/plan;
# no per-tenant override UI yet, see docs/documents/DOCUMENT_RETENTION.md).
DEFAULT_TENANT_STORAGE_QUOTA_MB = env.int("DEFAULT_TENANT_STORAGE_QUOTA_MB", default=1024)

# Raise Django's own upload-handling ceiling to match MAX_DOCUMENT_FILE_SIZE
# — otherwise a legitimately-sized document upload could be rejected by
# Django itself before this app's own, friendlier validation ever runs.
DATA_UPLOAD_MAX_MEMORY_SIZE = MAX_DOCUMENT_FILE_SIZE
FILE_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024  # buffer to a temp file above 5MB, never hold a big upload in RAM

# Temporary generated exports (spec section 80) — a bare number of days,
# read by apps.documents.tasks.cleanup_expired_documents.
TEMPORARY_DOCUMENT_RETENTION_DAYS = env.int("TEMPORARY_DOCUMENT_RETENTION_DAYS", default=7)

# -----------------------------------------------------------------------
# Public website (apps.storefront)
# -----------------------------------------------------------------------
# VAT already inside every price; shown to shoppers, never added.
STOREFRONT_VAT_PERCENT = env("STOREFRONT_VAT_PERCENT", default="13")
# How long an unconfirmed cash-on-delivery order keeps its stock.
STOREFRONT_COD_HOLD_HOURS = env.int("STOREFRONT_COD_HOLD_HOURS", default=24)
# Set to accept photo URLs on this origin too (cloud storage, e.g.
# "https://media.example.com"); uploaded photos need nothing here.
STOREFRONT_MEDIA_ORIGIN = env("STOREFRONT_MEDIA_ORIGIN", default="").rstrip("/")
# The site's REVALIDATE_SECRET. Empty: edits show within five minutes instead of at once.
STOREFRONT_REVALIDATE_SECRET = env("STOREFRONT_REVALIDATE_SECRET", default="")
STOREFRONT_REVALIDATE_URL = env("STOREFRONT_REVALIDATE_URL", default="https://{domain}/api/revalidate")

# -----------------------------------------------------------------------
# Couriers (apps.shipping). One account each, the platform's own; a
# platform admin chooses which shops may use it.
# -----------------------------------------------------------------------
# A booking sends a real rider. Off everywhere but the live server.
COURIERS_LIVE = env.bool("COURIERS_LIVE", default=False)
PICKNDROP_BASE_URL = env("PICKNDROP_BASE_URL", default="https://pickndropnepal.com")
PICKNDROP_API_KEY = env("PICKNDROP_API_KEY", default="")
PICKNDROP_API_SECRET = env("PICKNDROP_API_SECRET", default="")
NCM_BASE_URL = env("NCM_BASE_URL", default="https://portal.nepalcanmove.com/api")
NCM_API_TOKEN = env("NCM_API_TOKEN", default="")

# -----------------------------------------------------------------------
# Fonepay QR (apps.payments.providers.fonepay). Each shop has its own merchant
# account, so its money goes straight to its own bank:
#   FONEPAY_ACCOUNTS=KALO
#   FONEPAY_KALO_SHOP=<the shop's id, shown to platform admins in Website settings>
#   FONEPAY_KALO_MERCHANT_CODE / _SECRET / _USERNAME / _PASSWORD
# -----------------------------------------------------------------------
FONEPAY_BASE_URL = env("FONEPAY_BASE_URL", default="https://merchantapi.fonepay.com/api")
FONEPAY_ACCOUNTS = {
    env(f"FONEPAY_{name}_SHOP", default="").lower(): {
        part: env(f"FONEPAY_{name}_{part.upper()}", default="") for part in ("merchant_code", "secret", "username", "password")
    }
    for name in env.list("FONEPAY_ACCOUNTS", default=[])
}

# -----------------------------------------------------------------------
# Django REST Framework
# -----------------------------------------------------------------------
REST_FRAMEWORK = {
    # JWT is the primary, stateless mechanism every real client uses.
    # SessionAuthentication stays second so the browsable API keeps
    # working for local development (logged in via /admin/); it plays no
    # role in how the React frontend (or any other API client) authenticates.
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ],
    # Secure by default: an endpoint is private unless it explicitly opts
    # out (as the health check and most auth endpoints do). Safer than
    # defaulting to AllowAny and relying on every future view remembering
    # to lock itself down.
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_PAGINATION_CLASS": "common.pagination.pagination.StandardResultsSetPagination",
    "PAGE_SIZE": 25,
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
    "DEFAULT_PARSER_CLASSES": [
        "rest_framework.parsers.JSONParser",
    ],
    "EXCEPTION_HANDLER": "common.exceptions.handlers.custom_exception_handler",
    "DEFAULT_SCHEMA_CLASS": "rest_framework.schemas.openapi.AutoSchema",
    "TEST_REQUEST_DEFAULT_FORMAT": "json",
    "DATETIME_FORMAT": "iso-8601",
    "DATE_FORMAT": "iso-8601",
    # No DEFAULT_THROTTLE_CLASSES: throttling is opted into per view
    # (`throttle_classes = [ScopedRateThrottle]`) on the handful of
    # abuse-sensitive auth endpoints, not applied blindly to every
    # endpoint in the project (health checks and ordinary authenticated
    # reads have no reason to be rate-limited the same way login does).
    "DEFAULT_THROTTLE_RATES": {
        "register": env("AUTH_THROTTLE_REGISTER_RATE", default="5/min"),
        "login": env("AUTH_THROTTLE_LOGIN_RATE", default="10/min"),
        "token_refresh": env("AUTH_THROTTLE_TOKEN_REFRESH_RATE", default="30/min"),
        "password_reset": env("AUTH_THROTTLE_PASSWORD_RESET_RATE", default="5/min"),
        "email_verify_resend": env("AUTH_THROTTLE_EMAIL_RESEND_RATE", default="3/min"),
    },
}

# The browsable API's HTML renderer is added back only in development
# (see development.py) so production never renders HTML error/debug pages
# for API consumers.

# -----------------------------------------------------------------------
# JWT (djangorestframework-simplejwt)
# -----------------------------------------------------------------------
# A mature, well-maintained library — not a hand-rolled JWT
# implementation. The token_blacklist app (INSTALLED_APPS above) backs
# ROTATE_REFRESH_TOKENS / BLACKLIST_AFTER_ROTATION below with real
# database-tracked revocation; see apps/accounts/services.py for how
# logout and password change use it.
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=env.int("JWT_ACCESS_TOKEN_LIFETIME_MINUTES", default=15)),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=env.int("JWT_REFRESH_TOKEN_LIFETIME_DAYS", default=7)),
    # Every refresh mints a new refresh token and immediately blacklists
    # the one just used — a refresh token is single-use, closing the
    # replay window a static long-lived refresh token would otherwise
    # leave open for its entire lifetime if ever stolen.
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": False,  # AuthService.login() updates it explicitly (see services.py)
    "AUTH_HEADER_TYPES": ("Bearer",),
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
}

# -----------------------------------------------------------------------
# Auth token timeouts (email verification / password reset)
# -----------------------------------------------------------------------
# Independent of SIMPLE_JWT above — these govern the signed, single-use
# links emailed to users (see apps/accounts/tokens.py), not JWTs.
AUTH_EMAIL_VERIFICATION_TOKEN_TIMEOUT = env.int(
    "AUTH_EMAIL_VERIFICATION_TOKEN_TIMEOUT", default=60 * 60 * 24 * 3  # 3 days
)
AUTH_PASSWORD_RESET_TOKEN_TIMEOUT = env.int(
    "AUTH_PASSWORD_RESET_TOKEN_TIMEOUT", default=60 * 60  # 1 hour — shorter than verification: this one grants account takeover
)
AUTH_INVITE_TOKEN_TIMEOUT = env.int("AUTH_INVITE_TOKEN_TIMEOUT", default=60 * 60 * 24 * 7)  # a new shop's owner choosing the first password

# -----------------------------------------------------------------------
# Email
# -----------------------------------------------------------------------
# Console backend by default everywhere (safe, practical for local dev —
# see development.py) — production.py points this at real SMTP instead.
# Never hard-code provider credentials; always read from the environment.
EMAIL_BACKEND = env("EMAIL_BACKEND", default="django.core.mail.backends.console.EmailBackend")
EMAIL_HOST = env("EMAIL_HOST", default="localhost")
EMAIL_PORT = env.int("EMAIL_PORT", default=587)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=True)
# Django waits forever by default; a slow mail server must not hold a request.
EMAIL_TIMEOUT = env.int("EMAIL_TIMEOUT", default=10)
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="no-reply@erpfornepal.local")

# Base URL of the Phase 26 React frontend, used to construct links inside
# verification/reset emails (http://localhost:5173 is Vite's own default
# dev port).
FRONTEND_URL = env("FRONTEND_URL", default="http://localhost:5173")

# -----------------------------------------------------------------------
# CORS
# -----------------------------------------------------------------------
# No wildcard origin, ever. Each environment supplies its own explicit
# origin allowlist (ERP frontend, POS, e-commerce site, ...).
CORS_ALLOWED_ORIGINS = env.list("CORS_ALLOWED_ORIGINS", default=[])
CORS_ALLOW_CREDENTIALS = True
# django-cors-headers' own default_headers list doesn't know about this
# project's custom X-Tenant-ID header (apps.tenants.context) -- without
# adding it here, a real browser's preflight for any tenant-scoped
# request from a cross-origin frontend fails before the request is ever
# sent, regardless of CORS_ALLOWED_ORIGINS being correct. Found and fixed
# during Phase 26's own live frontend/backend connectivity check.
CORS_ALLOW_HEADERS = [*default_headers, "x-tenant-id"]

# -----------------------------------------------------------------------
# Security (baseline — production.py tightens this further)
# -----------------------------------------------------------------------
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = True

# -----------------------------------------------------------------------
# Logging
# -----------------------------------------------------------------------
# Console output everywhere (so `docker logs` / systemd journal / any log
# aggregator can pick it up) plus a rotating file for local persistence.
# Deliberately never logs request bodies, headers, or exception locals —
# those can carry passwords, tokens, or personal data.
LOG_LEVEL = env("DJANGO_LOG_LEVEL", default="INFO")
LOG_DIR = BASE_DIR / "logs"
LOG_DIR.mkdir(exist_ok=True)

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "[{asctime}] {levelname} {name} - {message}",
            "style": "{",
        },
        "simple": {
            "format": "{levelname} {message}",
            "style": "{",
        },
    },
    "handlers": {
        "console": {
            "level": LOG_LEVEL,
            "class": "logging.StreamHandler",
            "formatter": "verbose",
        },
        "file": {
            "level": LOG_LEVEL,
            "class": "common.log_files.SharedRotatingFileHandler",
            "filename": LOG_DIR / "django.log",
            "maxBytes": 10 * 1024 * 1024,  # 10 MB
            "backupCount": 5,
            "formatter": "verbose",
        },
    },
    "root": {
        "handlers": ["console"],
        "level": LOG_LEVEL,
    },
    "loggers": {
        "django": {
            "handlers": ["console", "file"],
            "level": LOG_LEVEL,
            "propagate": False,
        },
        "django.request": {
            "handlers": ["console", "file"],
            "level": "ERROR",
            "propagate": False,
        },
        "django.security": {
            "handlers": ["console", "file"],
            "level": "WARNING",
            "propagate": False,
        },
        # Dedicated namespace for this project's own application code.
        # Later phases log as "erpfornepal.<app_name>".
        "erpfornepal": {
            "handlers": ["console", "file"],
            "level": LOG_LEVEL,
            "propagate": False,
        },
    },
}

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

from pathlib import Path

import environ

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
]

# Business/domain apps live under `apps/`. None exist yet — Phase 01 is
# foundation only. Later phases append their app labels here, e.g.
# "apps.tenants", "apps.products".
LOCAL_APPS = []

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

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
# Django REST Framework
# -----------------------------------------------------------------------
# Authentication itself is implemented in a later phase. What's configured
# here is the *shape* future auth plugs into: session auth for the
# browsable API during development, everything else denied by default.
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
    ],
    # Secure by default: an endpoint is private unless it explicitly opts
    # out (as the health check does). Safer than defaulting to AllowAny
    # and relying on every future view remembering to lock itself down.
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
}

# The browsable API's HTML renderer is added back only in development
# (see development.py) so production never renders HTML error/debug pages
# for API consumers.

# -----------------------------------------------------------------------
# CORS
# -----------------------------------------------------------------------
# No wildcard origin, ever. Each environment supplies its own explicit
# origin allowlist (ERP frontend, POS, e-commerce site, ...).
CORS_ALLOWED_ORIGINS = env.list("CORS_ALLOWED_ORIGINS", default=[])
CORS_ALLOW_CREDENTIALS = True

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
            "class": "logging.handlers.RotatingFileHandler",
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

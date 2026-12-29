"""
Settings for the throwaway backend (scripts/sandbox/up.mjs): the real Django
project, but every write goes to .sandbox/ in this repo. Nothing in
../clothing/backend is changed: own database, own media folder, console logs.
"""
import os
from pathlib import Path

from config.settings.development import *  # noqa: F401,F403
from config.settings.development import LOGGING, MIDDLEWARE

from apps.payments.tests.fake_fonepay import ACCOUNT

ROOT = Path(os.environ["SANDBOX_DIR"])
MEDIA_ROOT = PUBLIC_MEDIA_ROOT = ROOT / "media"
PRIVATE_STORAGE_ROOT = ROOT / "private"
EMAIL_BACKEND = "django.core.mail.backends.filebased.EmailBackend"  # read the codes in .sandbox/mail
EMAIL_FILE_PATH = ROOT / "mail"
STOREFRONT_REVALIDATE_URL = "http://127.0.0.1:3044/api/revalidate"
# The courier on this computer (apps/shipping/tests/fake_courier.py), never a real one: these replace the keys in the backend's .env.
COURIERS_LIVE = True
PICKNDROP_BASE_URL = "http://127.0.0.1:8045"
PICKNDROP_API_KEY, PICKNDROP_API_SECRET = "key", "secret"
NCM_BASE_URL = "http://127.0.0.1:8045/api"
NCM_API_TOKEN = "ncm-token"
# Fonepay on this computer (apps/payments/tests/fake_fonepay.py): no code here can take money.
FONEPAY_BASE_URL = "http://127.0.0.1:8046/api"
FONEPAY_ACCOUNTS = {os.environ["SANDBOX_TENANT"]: ACCOUNT} if os.environ.get("SANDBOX_TENANT") else {}
CORS_ALLOWED_ORIGINS = [f"http://localhost:{port}" for port in (5175, 5176, 5177)]  # the admin app, for scripts/sandbox/admin.mjs, money.mjs and platform.mjs
MIDDLEWARE = [m for m in MIDDLEWARE if "debug_toolbar" not in m]
LOGGING["handlers"].pop("file", None)
for logger in LOGGING["loggers"].values():
    logger["handlers"] = ["console"]
    logger["level"] = "WARNING"
LOGGING["root"]["level"] = "WARNING"
SILENCED_SYSTEM_CHECKS = ["debug_toolbar.W001"]

# the journeys sign in many times, all from this computer, and at the same time
REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"].update(login="100/min", token_refresh="300/min")  # noqa: F405

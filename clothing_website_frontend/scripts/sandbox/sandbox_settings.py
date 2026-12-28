"""
Settings for the throwaway backend (scripts/sandbox/up.mjs): the real Django
project, but every write goes to .sandbox/ in this repo. Nothing in
../clothing/backend is changed: own database, own media folder, console logs.
"""
import os
from pathlib import Path

from config.settings.development import *  # noqa: F401,F403
from config.settings.development import LOGGING, MIDDLEWARE

ROOT = Path(os.environ["SANDBOX_DIR"])
MEDIA_ROOT = PUBLIC_MEDIA_ROOT = ROOT / "media"
PRIVATE_STORAGE_ROOT = ROOT / "private"
EMAIL_BACKEND = "django.core.mail.backends.dummy.EmailBackend"
MIDDLEWARE = [m for m in MIDDLEWARE if "debug_toolbar" not in m]
LOGGING["handlers"].pop("file", None)
for logger in LOGGING["loggers"].values():
    logger["handlers"] = ["console"]
    logger["level"] = "WARNING"
LOGGING["root"]["level"] = "WARNING"
SILENCED_SYSTEM_CHECKS = ["debug_toolbar.W001"]

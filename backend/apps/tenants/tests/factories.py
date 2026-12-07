"""Small, dependency-free test helpers — no factory_boy, not worth the
dependency for the handful of objects Phase 02's tests need."""

from django.contrib.auth import get_user_model

User = get_user_model()

_counter = 0


def _next_n():
    global _counter
    _counter += 1
    return _counter


def make_user(label=None, **kwargs):
    """`label` becomes the local part of the user's email
    (label@example.com) — a stand-in for the old username-based helper,
    kept so call sites can still name a user memorably in test code."""
    label = label or f"user{_next_n()}"
    email = kwargs.pop("email", f"{label}@example.com")
    kwargs.setdefault("password", "pass1234!")
    return User.objects.create_user(email=email, **kwargs)


def make_superuser(label=None, **kwargs):
    label = label or f"admin{_next_n()}"
    email = kwargs.pop("email", f"{label}@example.com")
    kwargs.setdefault("password", "pass1234!")
    return User.objects.create_superuser(email=email, **kwargs)

"""Small, dependency-free test helpers — no factory_boy, not worth the
dependency for the handful of objects Phase 02's tests need."""

from django.contrib.auth import get_user_model

User = get_user_model()

_counter = 0


def _next_n():
    global _counter
    _counter += 1
    return _counter


def make_user(username=None, **kwargs):
    username = username or f"user{_next_n()}"
    kwargs.setdefault("email", f"{username}@example.com")
    kwargs.setdefault("password", "pass1234!")
    return User.objects.create_user(username=username, **kwargs)


def make_superuser(username=None, **kwargs):
    username = username or f"admin{_next_n()}"
    kwargs.setdefault("email", f"{username}@example.com")
    kwargs.setdefault("password", "pass1234!")
    return User.objects.create_superuser(username=username, **kwargs)

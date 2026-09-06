from django.contrib.auth import get_user_model

from apps.accounts.models import UserStatus

User = get_user_model()

_counter = 0


def _next_n():
    global _counter
    _counter += 1
    return _counter


def make_user(label=None, verified=True, **kwargs):
    label = label or f"user{_next_n()}"
    email = kwargs.pop("email", f"{label}@example.com")
    kwargs.setdefault("password", "pass1234!")
    user = User.objects.create_user(email=email, **kwargs)
    if verified:
        from django.utils import timezone

        user.email_verified_at = timezone.now()
        user.save(update_fields=["email_verified_at"])
    return user


def make_superuser(label=None, **kwargs):
    label = label or f"admin{_next_n()}"
    email = kwargs.pop("email", f"{label}@example.com")
    kwargs.setdefault("password", "pass1234!")
    return User.objects.create_superuser(email=email, **kwargs)


def make_suspended_user(label=None, **kwargs):
    user = make_user(label, **kwargs)
    user.status = UserStatus.SUSPENDED
    user.save(update_fields=["status"])
    user.refresh_from_db()
    return user


def make_inactive_user(label=None, **kwargs):
    user = make_user(label, **kwargs)
    user.status = UserStatus.INACTIVE
    user.save(update_fields=["status"])
    user.refresh_from_db()
    return user

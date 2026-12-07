from django.utils.text import slugify

from .models import Tenant


def generate_unique_slug(name, preferred_slug=None):
    """
    Normalize `preferred_slug` (or `name`, if no slug was requested) into
    a unique, URL-safe slug, appending -2, -3, ... on collision.

    Not perfectly race-free under concurrent creation of the same name —
    the model's unique constraint on `slug` is the real guarantee; this
    just means the common case doesn't need a retry loop at the call site.
    """
    base = slugify(preferred_slug or name)
    if not base:
        raise ValueError("Could not derive a slug from the given name.")

    candidate = base
    suffix = 2
    while Tenant.objects.filter(slug=candidate).exists():
        candidate = f"{base}-{suffix}"
        suffix += 1
    return candidate

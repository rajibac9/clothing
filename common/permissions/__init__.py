"""
Shared DRF permission classes.

Empty in Phase 01 on purpose: authentication and authorization are
designed in a later phase (Phase 02 introduces tenancy, which most
permission logic here will depend on — e.g. "is this user a member of
the business that owns this record"). Adding permission classes ahead of
that would mean rewriting them once real auth exists.

DRF's own IsAuthenticated is used as the project-wide default in the
meantime (see REST_FRAMEWORK["DEFAULT_PERMISSION_CLASSES"] in
config/settings/base.py).
"""

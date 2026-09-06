"""
Shared middleware.

Empty in Phase 01. Django's built-in logging (django.request /
django.security loggers, configured in config/settings/base.py) already
covers request-level error logging, so no custom middleware is needed
just to satisfy the Phase 01 logging requirement. Candidates for a later
phase: request-ID tagging for log correlation, tenant resolution (Phase
02), audit-trail capture.
"""

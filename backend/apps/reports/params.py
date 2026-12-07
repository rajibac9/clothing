"""Shared query-param parsing for every report view — one place that
turns `?period=&date_from=&date_to=` into a resolved `Period` (never
trusting a raw client date range without validation), and a couple of
other cross-cutting parameter helpers (Development Rule: never let a
client pass an arbitrary field/limit straight into the ORM)."""

from datetime import datetime

from common.exceptions.exceptions import ApplicationError

from .constants import ALLOWED_TOP_N, DEFAULT_TOP_N
from .dates import resolve_period


def _parse_date(value, field_name):
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        raise ApplicationError(f"{field_name} must be in YYYY-MM-DD format.")


def resolve_period_from_request(request, tenant):
    params = request.query_params
    date_from = _parse_date(params.get("date_from"), "date_from")
    date_to = _parse_date(params.get("date_to"), "date_to")
    return resolve_period(tenant=tenant, preset=params.get("period"), date_from=date_from, date_to=date_to)


def resolve_top_n(request):
    raw = request.query_params.get("limit")
    if not raw:
        return DEFAULT_TOP_N
    try:
        value = int(raw)
    except ValueError:
        raise ApplicationError("limit must be an integer.")
    if value not in ALLOWED_TOP_N:
        raise ApplicationError(f"limit must be one of {sorted(ALLOWED_TOP_N)}.")
    return value


def resolve_sort(request, allowed, *, default, param_name="sort_by"):
    value = request.query_params.get(param_name, default)
    if value not in allowed:
        raise ApplicationError(f"{param_name} must be one of {sorted(allowed)}.")
    return value

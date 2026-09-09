"""
Duplicate-customer detection (Phase 11 spec sections 20-21, 57).
Returns POSSIBLE matches only — never blocks creation, never merges.
Retail customer data is inherently messy (spec section 20: two
unrelated people can share a name); the only thing this project is
confident enough to actually ENFORCE is `customer_number` uniqueness
(a database constraint) — everything else here is advisory.

PHONE MATCHING HAPPENS IN PYTHON, not SQL: `phone`/`mobile_phone` are
stored exactly as given (models/customer.py never reformats them), so
"+977 984-123-4567" and "9841234567" are different strings in the
database even though `normalize_phone()` treats them as the same
number. An exact-match `Q(phone=normalize_phone(query))` would miss
that. Instead, this pulls the tenant's own candidate phones (a bounded,
tenant-scoped, `.only()`-projected query — never the whole table) and
compares NORMALIZED forms in Python, then unions those pks with the
cheap, exact SQL matches (email/company_name/name) into one final
queryset.

`merge_customers()` is deliberately NOT implemented (spec section 21) —
this module exists so a future phase can build one against real match
candidates without having to invent the matching logic from scratch.
"""

from django.db.models import Q

from ..models import Customer
from ..validators import normalize_phone

MAX_RESULTS = 20
MAX_PHONE_CANDIDATES = 5000  # a generous bound on how many rows get compared in Python per lookup


def _phone_match_pks(tenant, normalized_targets):
    if not normalized_targets:
        return set()
    candidates = Customer.objects.filter(tenant=tenant).exclude(phone="", mobile_phone="").only(
        "pk", "phone", "mobile_phone"
    )[:MAX_PHONE_CANDIDATES]
    matches = set()
    for candidate in candidates:
        if normalize_phone(candidate.phone) in normalized_targets or normalize_phone(candidate.mobile_phone) in normalized_targets:
            matches.add(candidate.pk)
    return matches


def find_possible_duplicate_customers(
    *, tenant, email="", phone="", mobile_phone="", first_name="", last_name="", company_name="", exclude_pk=None
):
    conditions = Q()
    has_criteria = False

    if email:
        conditions |= Q(email__iexact=email)
        has_criteria = True

    if company_name:
        conditions |= Q(company_name__iexact=company_name)
        has_criteria = True

    if first_name and last_name:
        conditions |= Q(first_name__iexact=first_name, last_name__iexact=last_name)
        has_criteria = True

    normalized_targets = {normalize_phone(p) for p in (phone, mobile_phone) if normalize_phone(p)}
    if normalized_targets:
        has_criteria = True

    if not has_criteria:
        return Customer.objects.none()

    phone_matches = _phone_match_pks(tenant, normalized_targets)
    queryset = Customer.objects.filter(tenant=tenant).filter(conditions | Q(pk__in=phone_matches))
    if exclude_pk is not None:
        queryset = queryset.exclude(pk=exclude_pk)
    return queryset.distinct()[:MAX_RESULTS]

"""
Allowlists (Phase 21 spec section 84 — "never pass arbitrary SQL/order
fields from the client") and shared limits.
"""

DEFAULT_TOP_N = 10
MAX_TOP_N = 100
ALLOWED_TOP_N = (5, 10, 20, 50, 100)

# Sort keys a "top products"-style report may be asked to rank by —
# mapped to the actual annotation name inside each selector, never a raw
# client-supplied field/column name.
PRODUCT_SORT_FIELDS = {"revenue", "units", "profit", "margin"}

TREND_GROUPINGS = {"day", "week", "month", "quarter", "year"}

MAX_EXPORT_ROWS = 10000

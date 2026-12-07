from django.db import models


class ReturnStatus(models.TextChoices):
    """
    Phase 15 spec's own 7-state lifecycle, a strictly linear one-way DAG
    — no state here is system-computed the way SalesOrder's
    PARTIALLY_FULFILLED/FULFILLED are (Development Rule 38's OTHER
    branch: not every multi-step lifecycle needs a system-only carve-out
    — this one doesn't, every transition is a genuine staff/customer
    decision), so `services/returns.py`'s single `VALID_RETURN_TRANSITIONS`
    dict is the complete picture.

        DRAFT -> REQUESTED -> APPROVED -> RECEIVED -> COMPLETED
                     \\            \\
                      -> REJECTED   -> CANCELLED
                 (DRAFT/REQUESTED/APPROVED can all CANCEL; once RECEIVED,
                  physical stock has already moved back — no more
                  cancelling, only COMPLETED remains reachable.)
    """

    DRAFT = "draft", "Draft"
    REQUESTED = "requested", "Requested"
    APPROVED = "approved", "Approved"
    RECEIVED = "received", "Received"
    COMPLETED = "completed", "Completed"
    REJECTED = "rejected", "Rejected"
    CANCELLED = "cancelled", "Cancelled"

    @classmethod
    def terminal_statuses(cls):
        return {cls.COMPLETED, cls.REJECTED, cls.CANCELLED}

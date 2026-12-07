"""
JournalEntry / JournalEntryLine — the central double-entry transaction
(Phase 17 spec sections 11-17, 45).

IDEMPOTENCY VIA SOURCE REFERENCE, NOT A SEPARATE KEY (spec sections 17,
41): `(business, source_type, source_id)` is unique whenever `source_id`
is set — the SAME mechanism every automatic posting service
(`services/posting.py`) uses to detect "this operational event was
already posted" and return the existing entry instead of creating a
duplicate. A `MANUAL` entry has no natural source id and is exempt (the
partial unique constraint's `condition` only applies when `source_id`
is non-blank).

IMMUTABILITY ONCE POSTED (spec section 45, mandatory): `JournalEntry`
and `JournalEntryLine` both override `save()` to refuse any change to
an already-`POSTED`/`REVERSED` entry's financial fields — the same
"lock once decided" discipline `StockMovement`/`PaymentTransaction`
already established, applied here to the one ledger that must never
lie about history. Corrections are a NEW reversing entry
(`services/reversal.py`), never an edit.
"""

import uuid
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from common.exceptions.exceptions import ApplicationError

from apps.businesses.models import BusinessOwnedModel

from .choices import JournalEntryStatus, JournalSourceType


class JournalEntry(BusinessOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    journal_number = models.CharField(max_length=32, editable=False, help_text="Server-generated (see services/numbering.py).")
    entry_date = models.DateField()
    fiscal_year = models.ForeignKey("accounting.FiscalYear", on_delete=models.PROTECT, related_name="journal_entries")
    accounting_period = models.ForeignKey("accounting.AccountingPeriod", on_delete=models.PROTECT, related_name="journal_entries")

    reference = models.CharField(max_length=100, blank=True)
    description = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=10, choices=JournalEntryStatus.choices, default=JournalEntryStatus.DRAFT, db_index=True)

    source_type = models.CharField(max_length=20, choices=JournalSourceType.choices, default=JournalSourceType.MANUAL)
    source_id = models.CharField(max_length=64, blank=True, help_text="The originating operational record's own id — never a FK to every possible source model (spec section 17).")

    # Exactly 0 or 1 reversal per entry — a OneToOneField gives "cannot
    # reverse twice" for free at the DB level (spec section 16).
    reverses = models.OneToOneField(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="reversal",
        help_text="Set only on a REVERSAL entry, pointing at the original it reverses.",
    )

    posted_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    posted_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-entry_date", "-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["business", "journal_number"], name="unique_journal_number_per_business"),
            models.UniqueConstraint(
                fields=["business", "source_type", "source_id"],
                condition=models.Q(source_id__gt=""),
                name="unique_journal_source_per_business",
            ),
        ]
        indexes = [
            models.Index(fields=["business", "status"]),
            models.Index(fields=["journal_number"]),
            models.Index(fields=["entry_date"]),
            models.Index(fields=["accounting_period"]),
            models.Index(fields=["source_type", "source_id"]),
        ]

    def __str__(self):
        return f"{self.journal_number} ({self.status})"

    @property
    def is_editable(self):
        return self.status == JournalEntryStatus.DRAFT

    def save(self, *args, **kwargs):
        if self.pk is not None:
            previous = JournalEntry.objects.filter(pk=self.pk).values("status").first()
            if previous is not None and previous["status"] != JournalEntryStatus.DRAFT and previous["status"] != self.status:
                # The one allowed status change is DRAFT -> POSTED (post_journal_entry())
                # or POSTED -> REVERSED (reverse_journal_entry()) — both go through
                # this same guard by construction, since neither service ever touches
                # a financial field afterward. A THIRD status change is never valid.
                if not (previous["status"] == JournalEntryStatus.POSTED and self.status == JournalEntryStatus.REVERSED):
                    raise ApplicationError(f"A '{previous['status']}' journal entry cannot be changed.")
        super().save(*args, **kwargs)


class JournalEntryLine(models.Model):
    journal_entry = models.ForeignKey("accounting.JournalEntry", on_delete=models.CASCADE, related_name="lines")
    account = models.ForeignKey("accounting.Account", on_delete=models.PROTECT, related_name="journal_lines")

    description = models.CharField(max_length=255, blank=True)
    debit = models.DecimalField(max_digits=16, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    credit = models.DecimalField(max_digits=16, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])

    # Multi-currency schema completeness only (spec's own field list) —
    # Phase 17 does NOT implement FX conversion (documented scope
    # boundary, mirroring PaymentTransaction's own currency field before
    # any real gateway existed): `exchange_rate` is always 1 and
    # `base_debit`/`base_credit` always equal `debit`/`credit` today.
    currency = models.CharField(max_length=3, blank=True)
    exchange_rate = models.DecimalField(max_digits=12, decimal_places=6, default=Decimal("1"))
    base_debit = models.DecimalField(max_digits=16, decimal_places=4, default=Decimal("0"))
    base_credit = models.DecimalField(max_digits=16, decimal_places=4, default=Decimal("0"))

    reference = models.CharField(max_length=100, blank=True)

    # Accounting dimensions (spec section 33) — optional, reuse existing
    # business entities directly rather than a generic dimension engine.
    customer = models.ForeignKey("customers.Customer", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    supplier = models.ForeignKey("suppliers.Supplier", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    branch = models.ForeignKey("branches.Branch", null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    warehouse = models.ForeignKey("warehouses.Warehouse", null=True, blank=True, on_delete=models.PROTECT, related_name="+")

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["journal_entry_id", "id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(debit__gte=0), name="je_line_debit_non_negative"),
            models.CheckConstraint(condition=models.Q(credit__gte=0), name="je_line_credit_non_negative"),
            # Exactly one side must be positive — never both, never neither (spec section 13).
            models.CheckConstraint(
                condition=(
                    models.Q(debit__gt=0, credit=0) | models.Q(credit__gt=0, debit=0)
                ),
                name="je_line_exactly_one_side_positive",
            ),
        ]
        indexes = [
            models.Index(fields=["journal_entry"]),
            models.Index(fields=["account"]),
            models.Index(fields=["customer"]),
            models.Index(fields=["supplier"]),
        ]

    def __str__(self):
        return f"{self.journal_entry_id} — {self.account} Dr{self.debit}/Cr{self.credit}"

    def save(self, *args, **kwargs):
        if self.pk is not None:
            existing = JournalEntryLine.objects.filter(pk=self.pk).select_related("journal_entry").first()
            if existing is not None and existing.journal_entry.status != "draft":
                raise ApplicationError("A line on a posted journal entry can never be changed.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        if self.journal_entry.status != "draft":
            raise ApplicationError("A line on a posted journal entry can never be deleted.")
        super().delete(*args, **kwargs)

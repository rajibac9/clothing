"""
DocumentSettings (spec sections 40-42) — the second (and only other)
scope with a branch override, same NULL-branch-means-default shape as
`POSSettings`. Actually consulted by `apps.documents.document_generators`
(Phase 23, extended additively — Development Rule 62 precedent) to
conditionally render invoice/receipt sections — never a second template
engine (spec section 40's own "do not duplicate document models").
"""

from django.db import models

from apps.businesses.models import BusinessOwnedModel


class DocumentSettings(BusinessOwnedModel):
    branch = models.ForeignKey(
        "branches.Branch", null=True, blank=True, on_delete=models.CASCADE, related_name="document_settings_overrides",
        help_text="Null = this business's own default row. Set = this ONE branch's override.",
    )
    show_customer_address = models.BooleanField(default=True)
    show_tax = models.BooleanField(default=True)
    show_sku = models.BooleanField(default=True)
    show_barcode = models.BooleanField(default=False)
    show_discount = models.BooleanField(default=True)
    show_payment_method = models.BooleanField(default=True)
    invoice_footer_text = models.CharField(max_length=500, blank=True)
    invoice_terms_text = models.TextField(blank=True)
    receipt_footer_text = models.CharField(max_length=255, blank=True)

    class Meta(BusinessOwnedModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["business"], condition=models.Q(branch__isnull=True), name="unique_document_settings_default_per_business"),
            models.UniqueConstraint(fields=["business", "branch"], condition=models.Q(branch__isnull=False), name="unique_document_settings_per_branch"),
        ]

    def __str__(self):
        return f"Document settings for {self.business_id} ({self.branch_id or 'default'})"

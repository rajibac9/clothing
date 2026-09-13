"""Numbering prefix override — spec sections 36-39, 90-91."""

from django.db import connection
from django.test import TestCase, TransactionTestCase

from apps.expenses.services.numbering import next_expense_number
from apps.purchasing.services.numbering import next_document_number
from apps.sales.services.numbering import next_sales_order_number
from apps.settings import services

from .factories import make_tenant_with_business


class NumberingPrefixTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def test_default_prefix_used_when_no_override_configured(self):
        number = next_sales_order_number(tenant=self.tenant)
        self.assertTrue(number.startswith("SO-"))

    def test_override_applies_to_every_existing_caller_automatically(self):
        services.set_document_prefix(tenant=self.tenant, business=self.business, document_type="sales_order", prefix="SALE", actor=self.owner)
        number = next_sales_order_number(tenant=self.tenant)
        self.assertTrue(number.startswith("SALE-"))

    def test_override_is_scoped_per_document_type(self):
        services.set_document_prefix(tenant=self.tenant, business=self.business, document_type="sales_order", prefix="SALE", actor=self.owner)
        expense_number = next_expense_number(tenant=self.tenant)
        self.assertTrue(expense_number.startswith("EXP-"))  # untouched — only sales_order was overridden

    def test_changing_prefix_never_renumbers_or_collides_with_already_issued_numbers(self):
        first = next_document_number(tenant=self.tenant, document_type="sales_order", prefix="SO")
        self.assertTrue(first.startswith("SO-"))
        self.assertTrue(first.endswith("000001"))

        services.set_document_prefix(tenant=self.tenant, business=self.business, document_type="sales_order", prefix="SALE", actor=self.owner)
        second = next_document_number(tenant=self.tenant, document_type="sales_order", prefix="SO")  # caller's own default, still overridden
        self.assertNotEqual(first, second)
        self.assertTrue(second.startswith("SALE-"))
        # The counter CONTINUED (000002) — it did not restart at 1 for the new prefix,
        # and the first number (now carrying the OLD prefix) is untouched.
        self.assertTrue(second.endswith("000002"))

    def test_prefix_change_is_audited(self):
        from apps.settings.models import SettingsChangeLog

        services.set_document_prefix(tenant=self.tenant, business=self.business, document_type="sales_order", prefix="SALE", actor=self.owner)
        services.set_document_prefix(tenant=self.tenant, business=self.business, document_type="sales_order", prefix="ORDER", actor=self.owner)
        self.assertTrue(SettingsChangeLog.objects.filter(tenant=self.tenant, scope="numbering", field_name="sales_order").exists())

    def test_invalid_prefix_format_rejected(self):
        from django.core.exceptions import ValidationError as DjangoValidationError

        with self.assertRaises(DjangoValidationError):
            services.set_document_prefix(tenant=self.tenant, business=self.business, document_type="sales_order", prefix="bad prefix!", actor=self.owner)


class NumberingConcurrencyWithOverrideTests(TransactionTestCase):
    """spec section 39 — concurrency safety is untouched by the prefix
    override (still `apps.purchasing.models.DocumentSequence`'s own
    select_for_update, never re-implemented here)."""

    def test_concurrent_numbering_with_an_override_never_collides(self):
        import threading

        tenant, owner, business = make_tenant_with_business()
        services.set_document_prefix(tenant=tenant, business=business, document_type="sales_order", prefix="SALE", actor=owner)

        results = []

        def _issue():
            try:
                results.append(next_sales_order_number(tenant=tenant))
            finally:
                connection.close()

        threads = [threading.Thread(target=_issue) for _ in range(10)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        self.assertEqual(len(results), len(set(results)), "every issued number must be unique")
        self.assertTrue(all(r.startswith("SALE-") for r in results))

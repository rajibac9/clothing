from decimal import Decimal

from django.test import TestCase

from apps.accounting.services import add_journal_line, create_journal_entry, post_journal_entry
from apps.accounting.services.ar_ap import customer_receivable_balance, supplier_payable_balance

from .factories import make_customer, make_full_accounting_setup, make_supplier


class ArApTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.fiscal_year, self.accounts = make_full_accounting_setup()
        self.customer = make_customer(self.tenant)
        self.supplier = make_supplier(self.tenant)

    def test_customer_receivable_balance_after_sale(self):
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-05")
        add_journal_line(journal_entry=entry, account=self.accounts["ar"], debit=Decimal("100"), customer=self.customer)
        add_journal_line(journal_entry=entry, account=self.accounts["revenue"], credit=Decimal("100"), customer=self.customer)
        post_journal_entry(journal_entry=entry)

        balance = customer_receivable_balance(tenant=self.tenant, customer=self.customer)
        self.assertEqual(balance, Decimal("100"))

    def test_customer_receivable_balance_reduced_by_payment(self):
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-05")
        add_journal_line(journal_entry=entry, account=self.accounts["ar"], debit=Decimal("100"), customer=self.customer)
        add_journal_line(journal_entry=entry, account=self.accounts["revenue"], credit=Decimal("100"), customer=self.customer)
        post_journal_entry(journal_entry=entry)

        entry2 = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-06")
        add_journal_line(journal_entry=entry2, account=self.accounts["cash"], debit=Decimal("100"), customer=self.customer)
        add_journal_line(journal_entry=entry2, account=self.accounts["ar"], credit=Decimal("100"), customer=self.customer)
        post_journal_entry(journal_entry=entry2)

        balance = customer_receivable_balance(tenant=self.tenant, customer=self.customer)
        self.assertEqual(balance, Decimal("0"))

    def test_supplier_payable_balance(self):
        entry = create_journal_entry(tenant=self.tenant, business=self.business, entry_date="2026-01-05")
        add_journal_line(journal_entry=entry, account=self.accounts["inventory"], debit=Decimal("200"), supplier=self.supplier)
        add_journal_line(journal_entry=entry, account=self.accounts["ap"], credit=Decimal("200"), supplier=self.supplier)
        post_journal_entry(journal_entry=entry)

        balance = supplier_payable_balance(tenant=self.tenant, supplier=self.supplier)
        self.assertEqual(balance, Decimal("200"))

    def test_no_mapping_returns_zero(self):
        from .factories import make_tenant_with_business

        bare_tenant, _, _ = make_tenant_with_business()
        balance = customer_receivable_balance(tenant=bare_tenant, customer=self.customer)
        self.assertEqual(balance, Decimal("0"))

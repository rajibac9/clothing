"""Phase 11 spec sections 20-21, 57 — duplicate-customer detection: possible matches, never auto-merge."""

from django.test import TestCase

from apps.customers.services import create_customer, find_possible_duplicate_customers

from .factories import make_customer, make_tenant_with_owner


class DuplicateDetectionTests(TestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()

    def test_same_email_flagged(self):
        existing = make_customer(self.tenant, first_name="A", email="dup@example.com")
        matches = find_possible_duplicate_customers(tenant=self.tenant, email="dup@example.com")
        self.assertIn(existing.pk, [m.pk for m in matches])

    def test_same_phone_flagged(self):
        """normalize_phone() strips punctuation/whitespace only — it does
        NOT reconcile a missing vs. present country code (that needs a
        real phone library, deliberately out of scope; see
        validators.py's own docstring), so the match here uses the same
        digits in both formats, just written with different punctuation."""
        existing = make_customer(self.tenant, first_name="A", phone="984-123-4567")
        matches = find_possible_duplicate_customers(tenant=self.tenant, phone="9841234567")
        self.assertIn(existing.pk, [m.pk for m in matches])

    def test_same_company_name_flagged(self):
        existing = create_customer(tenant=self.tenant, customer_type="business", company_name="ABC Trading")
        matches = find_possible_duplicate_customers(tenant=self.tenant, company_name="abc trading")
        self.assertIn(existing.pk, [m.pk for m in matches])

    def test_similar_name_flagged(self):
        existing = make_customer(self.tenant, first_name="John", last_name="Smith")
        matches = find_possible_duplicate_customers(tenant=self.tenant, first_name="john", last_name="smith")
        self.assertIn(existing.pk, [m.pk for m in matches])

    def test_different_customer_not_flagged(self):
        make_customer(self.tenant, first_name="John", last_name="Smith", email="john@example.com")
        matches = find_possible_duplicate_customers(tenant=self.tenant, email="unrelated@example.com", first_name="Jane", last_name="Doe")
        self.assertEqual(list(matches), [])

    def test_exclude_pk_omits_self(self):
        customer = make_customer(self.tenant, first_name="A", email="self@example.com")
        matches = find_possible_duplicate_customers(tenant=self.tenant, email="self@example.com", exclude_pk=customer.pk)
        self.assertNotIn(customer.pk, [m.pk for m in matches])

    def test_creating_a_duplicate_is_not_blocked(self):
        """Duplicate detection is advisory only — it never prevents
        creation (spec section 20)."""
        make_customer(self.tenant, first_name="John", last_name="Smith", email="dup2@example.com")
        second = make_customer(self.tenant, first_name="John", last_name="Smith", email="dup2@example.com")
        self.assertIsNotNone(second.pk)

    def test_no_criteria_returns_empty(self):
        make_customer(self.tenant)
        matches = find_possible_duplicate_customers(tenant=self.tenant)
        self.assertEqual(list(matches), [])

    def test_cross_tenant_customers_never_flagged(self):
        other_tenant, _ = make_tenant_with_owner()
        make_customer(other_tenant, first_name="A", email="crosstenant@example.com")
        matches = find_possible_duplicate_customers(tenant=self.tenant, email="crosstenant@example.com")
        self.assertEqual(list(matches), [])

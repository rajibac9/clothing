"""Tax settings — spec sections 19-21, and the honest "no tax-rate engine
exists" scope decision (see models/tax.py's own docstring)."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.settings.models import SettingsChangeLog

from .factories import make_tenant_with_business


class TaxSettingsAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_defaults(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/settings/tax/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data["data"]["tax_enabled"])
        self.assertEqual(response.data["data"]["tax_display_mode"], "separate_on_invoice")

    def test_enabling_tax_is_logged(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch("/api/v1/settings/tax/", {"tax_enabled": True}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["data"]["tax_enabled"])
        self.assertTrue(SettingsChangeLog.objects.filter(tenant=self.tenant, scope="tax", field_name="tax_enabled").exists())

    def test_no_default_tax_rate_field_exists(self):
        """spec section 19 assumes a rate engine this project doesn't
        have (Phase 21's own finding) — this model deliberately has no
        rate/percentage field at all."""
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch("/api/v1/settings/tax/", {"default_tax_rate": "13"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)  # unknown fields are simply ignored by the write serializer
        self.assertNotIn("default_tax_rate", response.data["data"])

    def test_prices_include_tax_never_touches_stored_amounts(self):
        """spec section 20 — a display convention, never a calculation."""
        from decimal import Decimal

        from apps.inventory.services import create_opening_stock
        from apps.products.tests.factories import make_product
        from apps.sales.services import create_sales_order
        from apps.warehouses.tests.factories import make_warehouse

        warehouse = make_warehouse(self.business)
        product = make_product(self.tenant, selling_price=Decimal("100"))
        create_opening_stock(warehouse=warehouse, product=product, quantity=Decimal("5"))
        order = create_sales_order(
            tenant=self.tenant, warehouse=warehouse, currency=self.tenant.currency,
            lines=[{"product": product, "quantity": Decimal("1"), "unit_price": Decimal("100")}],
        )
        subtotal_before = order.subtotal

        self.client.force_authenticate(user=self.owner)
        self.client.patch("/api/v1/settings/tax/", {"prices_include_tax": True}, format="json", **self._headers())

        order.refresh_from_db()
        self.assertEqual(order.subtotal, subtotal_before)

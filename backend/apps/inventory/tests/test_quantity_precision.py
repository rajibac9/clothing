"""Phase 08 spec section 27 — quantity precision, driven by Phase 06's
Unit.decimal_precision."""

from decimal import Decimal

from django.test import TestCase

from apps.inventory.services import create_opening_stock
from apps.inventory.validators import validate_quantity_precision
from apps.products.services import UnitService
from common.exceptions.exceptions import ApplicationError

from .factories import make_product, make_tenant_with_warehouse


class QuantityPrecisionValidatorTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.pcs = UnitService.create_unit(tenant=self.tenant, code="TESTPCS", name="Test Pieces", decimal_precision=0)
        self.kg = UnitService.create_unit(tenant=self.tenant, code="TESTKG", name="Test Kilograms", decimal_precision=3)

    def test_whole_number_valid_for_zero_precision_unit(self):
        validate_quantity_precision(Decimal("5"), self.pcs)  # no exception

    def test_fractional_rejected_for_zero_precision_unit(self):
        with self.assertRaises(ApplicationError):
            validate_quantity_precision(Decimal("1.25"), self.pcs)

    def test_fractional_valid_within_unit_precision(self):
        validate_quantity_precision(Decimal("1.250"), self.kg)  # 3 places allowed

    def test_fractional_rejected_beyond_unit_precision(self):
        with self.assertRaises(ApplicationError):
            validate_quantity_precision(Decimal("0.5001").quantize(Decimal("0.0001")), self.kg)

    def test_trailing_zeros_do_not_count_as_extra_precision(self):
        # 2.500 normalizes to 2.5 — one meaningful decimal place, valid for KG (3).
        validate_quantity_precision(Decimal("2.500"), self.kg)
        # 2.00 normalizes to 2 — zero meaningful decimal places, valid even for PCS (0).
        validate_quantity_precision(Decimal("2.00"), self.pcs)

    def test_no_unit_skips_check(self):
        validate_quantity_precision(Decimal("1.23456"), None)  # no exception — nothing to validate against


class QuantityPrecisionServiceIntegrationTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()
        self.pcs = UnitService.create_unit(tenant=self.tenant, code="INTPCS", name="Integration Pieces", decimal_precision=0)
        self.product = make_product(self.tenant, sku="PREC-1", unit=self.pcs)

    def test_opening_stock_rejects_invalid_precision(self):
        with self.assertRaises(ApplicationError):
            create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("1.25"))

    def test_opening_stock_accepts_valid_precision(self):
        _, balance = create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("5"))
        self.assertEqual(balance.on_hand_quantity, Decimal("5"))

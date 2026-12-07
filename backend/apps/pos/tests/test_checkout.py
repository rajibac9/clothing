"""Phase 13 spec sections 12, 16, 19-20, 27, 38 — checkout flow, pricing, stock, idempotency."""

from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.inventory.models import InventoryBalance, StockMovement, StockMovementType
from apps.inventory.services import create_opening_stock
from apps.pos.services import add_cart_item, checkout_pos_cart, deactivate_register

from .factories import make_cart, make_customer, make_product, make_session, make_tenant_with_register


class CheckoutTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.branch, self.warehouse, self.register = make_tenant_with_register()
        self.session = make_session(self.tenant, self.register, self.owner)
        self.product = make_product(self.tenant, sku="CHK-1", selling_price=Decimal("25"))
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("50"))

    def _cart_with_item(self, quantity=Decimal("2"), customer=None):
        cart = make_cart(self.tenant, self.session, customer=customer, created_by=self.owner)
        add_cart_item(cart=cart, product=self.product, quantity=quantity)
        return cart

    def test_anonymous_checkout(self):
        cart = self._cart_with_item()
        completed_cart, sales_order, fulfillment = checkout_pos_cart(cart=cart, actor=self.owner)
        self.assertEqual(completed_cart.status, "completed")
        self.assertEqual(sales_order.status, "fulfilled")
        self.assertIsNone(sales_order.customer_id)
        self.assertTrue(fulfillment.fulfillment_number.startswith("FUL-"))

    def test_registered_customer_checkout(self):
        customer = make_customer(self.tenant, first_name="Jane", last_name="Doe")
        cart = self._cart_with_item(customer=customer)
        _, sales_order, _ = checkout_pos_cart(cart=cart, actor=self.owner)
        self.assertEqual(sales_order.customer_id, customer.id)
        self.assertEqual(sales_order.customer_name_snapshot, "Jane Doe")

    def test_checkout_decreases_inventory(self):
        cart = self._cart_with_item(quantity=Decimal("5"))
        checkout_pos_cart(cart=cart, actor=self.owner)
        balance = InventoryBalance.objects.get(warehouse=self.warehouse, item__product=self.product, item__variant__isnull=True)
        self.assertEqual(balance.on_hand_quantity, Decimal("45"))
        self.assertTrue(
            StockMovement.objects.filter(item__product=self.product, movement_type=StockMovementType.SALE, quantity=Decimal("-5")).exists()
        )

    def test_checkout_totals_use_server_side_price(self):
        cart = self._cart_with_item(quantity=Decimal("2"))
        _, sales_order, _ = checkout_pos_cart(cart=cart, actor=self.owner)
        self.assertEqual(sales_order.total_amount, Decimal("50.0000"))

    def test_insufficient_stock_rejected(self):
        cart = self._cart_with_item(quantity=Decimal("999"))
        with self.assertRaises(ApplicationError):
            checkout_pos_cart(cart=cart, actor=self.owner)

    def test_empty_cart_rejected(self):
        cart = make_cart(self.tenant, self.session, created_by=self.owner)
        with self.assertRaises(ApplicationError):
            checkout_pos_cart(cart=cart, actor=self.owner)

    def test_variant_product_checkout(self):
        from apps.products.tests.variant_factories import make_variant, make_variant_attribute

        base = make_product(self.tenant, sku="CHK-VBASE", selling_price=Decimal("15"))
        color, options = make_variant_attribute(self.tenant, "Color", ["Red"])
        variant = make_variant(
            base, sku="CHK-VAR-1", attribute_pairs=[(color, options["Red"])], selling_price=Decimal("18"), status="active"
        )
        create_opening_stock(warehouse=self.warehouse, variant=variant, quantity=Decimal("10"))

        cart = make_cart(self.tenant, self.session, created_by=self.owner)
        add_cart_item(cart=cart, product=base, variant=variant, quantity=Decimal("1"))
        _, sales_order, _ = checkout_pos_cart(cart=cart, actor=self.owner)
        self.assertEqual(sales_order.lines.first().unit_price, Decimal("18.0000"))

    def test_price_override_recorded_through_checkout(self):
        cart = make_cart(self.tenant, self.session, created_by=self.owner)
        add_cart_item(
            cart=cart, product=self.product, quantity=Decimal("1"), unit_price_override=Decimal("20"),
            price_override_reason="Manager discount", price_overridden_by=self.owner,
        )
        _, sales_order, _ = checkout_pos_cart(cart=cart, actor=self.owner)
        line = sales_order.lines.first()
        self.assertTrue(line.is_price_overridden)
        self.assertEqual(line.unit_price, Decimal("20.0000"))

    def test_inactive_register_blocks_checkout(self):
        cart = self._cart_with_item()
        deactivate_register(register=self.register)
        with self.assertRaises(ApplicationError):
            checkout_pos_cart(cart=cart, actor=self.owner)

    def test_cannot_checkout_twice(self):
        cart = self._cart_with_item()
        checkout_pos_cart(cart=cart, actor=self.owner)
        cart.refresh_from_db()
        with self.assertRaises(ApplicationError):
            checkout_pos_cart(cart=cart, actor=self.owner)

    def test_idempotency_key_on_cart_creation_returns_same_cart(self):
        from apps.pos.services import create_cart

        c1 = create_cart(tenant=self.tenant, session=self.session, created_by=self.owner, idempotency_key="checkout-key-1")
        c2 = create_cart(tenant=self.tenant, session=self.session, created_by=self.owner, idempotency_key="checkout-key-1")
        self.assertEqual(c1.pk, c2.pk)

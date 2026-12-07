"""Phase 13 spec sections 13, 25-26 — cart CRUD, hold/resume, cancellation."""

from decimal import Decimal

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.pos.services import (
    add_cart_item,
    calculate_cart_totals,
    cancel_cart,
    hold_cart,
    remove_cart_item,
    resume_cart,
    update_cart_item,
)

from .factories import make_cart, make_product, make_session, make_tenant_with_register


class CartTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.branch, self.warehouse, self.register = make_tenant_with_register()
        self.session = make_session(self.tenant, self.register, self.owner)
        self.cart = make_cart(self.tenant, self.session, created_by=self.owner)
        self.product = make_product(self.tenant, sku="CART-1", selling_price=Decimal("10"))

    def test_create_cart_defaults_to_draft(self):
        self.assertEqual(self.cart.status, "draft")
        self.assertIsNone(self.cart.customer_id)

    def test_add_item(self):
        item = add_cart_item(cart=self.cart, product=self.product, quantity=Decimal("2"))
        self.assertEqual(item.quantity, Decimal("2.0000"))

    def test_update_item_quantity(self):
        item = add_cart_item(cart=self.cart, product=self.product, quantity=Decimal("1"))
        updated = update_cart_item(item=item, quantity=Decimal("5"))
        self.assertEqual(updated.quantity, Decimal("5.0000"))

    def test_remove_item(self):
        item = add_cart_item(cart=self.cart, product=self.product, quantity=Decimal("1"))
        remove_cart_item(item=item)
        self.assertEqual(self.cart.items.count(), 0)

    def test_calculate_totals_uses_effective_price(self):
        add_cart_item(cart=self.cart, product=self.product, quantity=Decimal("3"))
        totals = calculate_cart_totals(cart=self.cart)
        self.assertEqual(totals["subtotal"], Decimal("30.0000"))

    def test_hold_and_resume(self):
        add_cart_item(cart=self.cart, product=self.product, quantity=Decimal("1"))
        held = hold_cart(cart=self.cart)
        self.assertEqual(held.status, "held")
        resumed = resume_cart(cart=held)
        self.assertEqual(resumed.status, "draft")

    def test_cannot_hold_empty_cart(self):
        with self.assertRaises(ApplicationError):
            hold_cart(cart=self.cart)

    def test_cannot_resume_twice(self):
        add_cart_item(cart=self.cart, product=self.product, quantity=Decimal("1"))
        held = hold_cart(cart=self.cart)
        resume_cart(cart=held)
        held.refresh_from_db()
        with self.assertRaises(ApplicationError):
            resume_cart(cart=held)

    def test_cannot_resume_cancelled_cart(self):
        add_cart_item(cart=self.cart, product=self.product, quantity=Decimal("1"))
        hold_cart(cart=self.cart)
        self.cart.refresh_from_db()
        cancelled = cancel_cart(cart=self.cart)
        with self.assertRaises(ApplicationError):
            resume_cart(cart=cancelled)

    def test_cancel_cart(self):
        cancelled = cancel_cart(cart=self.cart)
        self.assertEqual(cancelled.status, "cancelled")

    def test_cannot_modify_held_cart(self):
        add_cart_item(cart=self.cart, product=self.product, quantity=Decimal("1"))
        hold_cart(cart=self.cart)
        self.cart.refresh_from_db()
        with self.assertRaises(ApplicationError):
            add_cart_item(cart=self.cart, product=self.product, quantity=Decimal("1"))

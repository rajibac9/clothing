"""
POS integration (Phase 19 spec section 47) — the SAME Promotion Engine,
reached through `checkout_pos_cart`'s new, optional `coupon_code` param
(mirroring Phase 14's own `tenders` precedent). No POSPromotion/
POSDiscount model exists.
"""

from decimal import Decimal

from django.test import TestCase

from apps.inventory.services import create_opening_stock
from apps.pos.services import add_cart_item, checkout_pos_cart, create_cart, open_session
from apps.promotions.models import ChannelScope, PromotionUsage
from apps.promotions.services import activate_promotion

from .factories import make_product, make_promotion, make_tenant_with_business


class POSPromotionIntegrationTests(TestCase):
    def setUp(self):
        from apps.branches.tests.factories import make_branch
        from apps.pos.services import create_register
        from apps.warehouses.tests.factories import make_warehouse

        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.branch = make_branch(self.business)
        self.warehouse = make_warehouse(self.business, branch=self.branch)
        self.register = create_register(business=self.business, branch=self.branch, warehouse=self.warehouse, name="Register 1", code="REG-01")
        self.product = make_product(self.tenant, selling_price=Decimal("100"), status="active")
        create_opening_stock(warehouse=self.warehouse, product=self.product, quantity=Decimal("1000"))
        self.session = open_session(tenant=self.tenant, register=self.register, cashier=self.owner, opening_cash=Decimal("0"))

    def _cart_with_item(self):
        cart = create_cart(tenant=self.tenant, session=self.session, created_by=self.owner)
        add_cart_item(cart=cart, product=self.product, quantity=Decimal("1"))
        return cart

    def test_pos_channel_scoped_promotion_applies_at_checkout(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"), channel_scope="pos")
        activate_promotion(promotion=promo, actor=self.owner)

        cart = self._cart_with_item()
        cart, sales_order, fulfillment = checkout_pos_cart(cart=cart, actor=self.owner)
        sales_order.refresh_from_db()

        self.assertEqual(sales_order.lines.first().discount_amount, Decimal("10.0000"))
        self.assertEqual(sales_order.total_amount, Decimal("90.0000"))
        # The payment actually collected reflects the DISCOUNTED total, never the sticker price.
        self.assertEqual(sales_order.payment.amount_due, Decimal("90.0000"))
        self.assertEqual(sales_order.payment.amount_paid, Decimal("90.0000"))

    def test_sales_only_promotion_does_not_apply_at_pos(self):
        promo = make_promotion(self.tenant, self.business, percentage=Decimal("10"), channel_scope="sales")
        activate_promotion(promotion=promo, actor=self.owner)

        cart = self._cart_with_item()
        cart, sales_order, fulfillment = checkout_pos_cart(cart=cart, actor=self.owner)
        sales_order.refresh_from_db()
        self.assertEqual(sales_order.discount_amount, Decimal("0"))
        self.assertEqual(sales_order.lines.first().discount_amount, Decimal("0"))

    def test_pos_coupon_code_applies(self):
        from .factories import make_coupon

        promo = make_promotion(self.tenant, self.business, percentage=Decimal("15"), channel_scope="pos")
        make_coupon(promo, code="POS15")
        activate_promotion(promotion=promo, actor=self.owner)

        cart = self._cart_with_item()
        cart, sales_order, fulfillment = checkout_pos_cart(cart=cart, actor=self.owner, coupon_code="pos15")
        sales_order.refresh_from_db()
        self.assertEqual(sales_order.lines.first().discount_amount, Decimal("15.0000"))
        self.assertTrue(PromotionUsage.objects.filter(sales_order=sales_order, promotion=promo).exists())

from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.promotions.services import (
    activate_promotion,
    add_brand_target,
    add_branch_target,
    add_category_target,
    add_customer_group_target,
    add_customer_target,
    add_product_target,
    add_variant_target,
    remove_target,
)

from .factories import make_branch, make_brand, make_category, make_customer, make_customer_group, make_product, make_promotion, make_tenant_with_business


class TargetTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.promo = make_promotion(self.tenant, self.business, target_scope="specific_products")

    def test_add_and_remove_product_target(self):
        product = make_product(self.tenant)
        target = add_product_target(promotion=self.promo, product=product)
        self.assertEqual(list(self.promo.product_targets.all()), [target])
        remove_target(target=target)
        self.assertEqual(self.promo.product_targets.count(), 0)

    def test_duplicate_product_target_is_idempotent(self):
        product = make_product(self.tenant)
        add_product_target(promotion=self.promo, product=product)
        add_product_target(promotion=self.promo, product=product)
        self.assertEqual(self.promo.product_targets.count(), 1)

    def test_category_and_brand_targets(self):
        category = make_category(self.tenant)
        brand = make_brand(self.tenant)
        add_category_target(promotion=self.promo, category=category)
        add_brand_target(promotion=self.promo, brand=brand)
        self.assertEqual(self.promo.category_targets.count(), 1)
        self.assertEqual(self.promo.brand_targets.count(), 1)

    def test_customer_and_customer_group_targets(self):
        customer = make_customer(self.tenant)
        group = make_customer_group(self.tenant)
        add_customer_target(promotion=self.promo, customer=customer)
        add_customer_group_target(promotion=self.promo, customer_group=group)
        self.assertEqual(self.promo.customer_targets.count(), 1)
        self.assertEqual(self.promo.customer_group_targets.count(), 1)

    def test_branch_target_requires_same_business(self):
        from apps.warehouses.tests.factories import make_tenant_with_owner_and_business

        _t2, _o2, other_business = make_tenant_with_owner_and_business()
        other_branch = make_branch(other_business)
        with self.assertRaises(ApplicationError):
            add_branch_target(promotion=self.promo, branch=other_branch)

        own_branch = make_branch(self.business)
        add_branch_target(promotion=self.promo, branch=own_branch)
        self.assertEqual(self.promo.branch_targets.count(), 1)

    def test_cross_tenant_product_target_rejected(self):
        from apps.warehouses.tests.factories import make_tenant_with_owner_and_business

        _t2, _o2, other_business = make_tenant_with_owner_and_business()
        other_product = make_product(_t2)
        with self.assertRaises(ApplicationError):
            add_product_target(promotion=self.promo, product=other_product)

    def test_targets_frozen_once_activated(self):
        product = make_product(self.tenant)
        add_product_target(promotion=self.promo, product=product)
        activate_promotion(promotion=self.promo, actor=self.owner)
        other_product = make_product(self.tenant, sku="OTHER-SKU")
        with self.assertRaises(ApplicationError):
            add_product_target(promotion=self.promo, product=other_product)

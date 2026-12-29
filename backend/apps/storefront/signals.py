"""Any change an owner makes that shows on the website queues a refresh of the
pages it shows on. Stock is not here: the site always reads it live."""

from django.conf import settings
from django.db.models.signals import post_delete, post_save

from apps.branches.models import Branch
from apps.businesses.models import BusinessProfile
from apps.products.models import Category, Product, ProductImage, ProductVariant
from apps.settings.models import BusinessSettings, EcommerceSettings, TaxSettings
from apps.tenants.models import Tenant

from .services.refresh import enqueue


def _category_tags(category):
    """A piece also shows in every category above its own."""
    tags, seen = [], set()
    while category is not None and category.pk not in seen:
        seen.add(category.pk)
        tags.append(f"collection:{category.slug}")
        category = category.parent
    return tags


def _product_changed(product):
    enqueue(tenant_id=product.tenant_id, tags=[f"piece:{product.slug}", "collections", *_category_tags(product.category)])


def _listen(*models):
    """Connects a receiver to saves and deletes, silent until a site is connected."""

    def wrap(handler):
        def run(sender, instance, raw=False, origin=None, **kwargs):
            # A row deleted along with its parent needs no message of its own,
            # and its shop may be going too.
            deleted_with_parent = origin is not None and getattr(origin, "model", type(origin)) is not sender
            if settings.STOREFRONT_REVALIDATE_SECRET and not raw and not deleted_with_parent:
                handler(instance)

        for signal in (post_save, post_delete):
            for model in models:
                signal.connect(run, sender=model, weak=False, dispatch_uid=f"storefront.{handler.__name__}.{model.__name__}.{id(signal)}")
        return handler

    return wrap


@_listen(Product)
def product_changed(product):
    _product_changed(product)


@_listen(ProductVariant, ProductImage)
def part_of_product_changed(part):
    _product_changed(part.product)


@_listen(Category)
def category_changed(category):
    enqueue(tenant_id=category.tenant_id, tags=["collections", *_category_tags(category)])


@_listen(EcommerceSettings, TaxSettings)
def selling_rules_changed(row):
    enqueue(tenant_id=row.business.tenant_id, tags=["all"])  # they decide which products show at all


@_listen(BusinessSettings, Branch)
def shop_changed(row):
    enqueue(tenant_id=row.business.tenant_id, tags=["world"])


@_listen(BusinessProfile)
def profile_changed(profile):
    enqueue(tenant_id=profile.tenant_id, tags=["world"])


@_listen(Tenant)
def tenant_changed(tenant):
    enqueue(tenant_id=tenant.pk, tags=["world"])

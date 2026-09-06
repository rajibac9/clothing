from rest_framework.routers import SimpleRouter

from .views import (
    AttributeDefinitionViewSet,
    AttributeOptionViewSet,
    BrandViewSet,
    CategoryViewSet,
    ProductVariantViewSet,
    ProductViewSet,
    UnitViewSet,
)

router = SimpleRouter()
router.register("products", ProductViewSet, basename="product")
router.register("categories", CategoryViewSet, basename="category")
router.register("brands", BrandViewSet, basename="brand")
router.register("units", UnitViewSet, basename="unit")
router.register("attributes", AttributeDefinitionViewSet, basename="attribute")
router.register("attribute-options", AttributeOptionViewSet, basename="attribute-option")
router.register("variants", ProductVariantViewSet, basename="variant")

urlpatterns = router.urls

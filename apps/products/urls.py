from rest_framework.routers import SimpleRouter

from .views import AttributeDefinitionViewSet, BrandViewSet, CategoryViewSet, ProductViewSet, UnitViewSet

router = SimpleRouter()
router.register("products", ProductViewSet, basename="product")
router.register("categories", CategoryViewSet, basename="category")
router.register("brands", BrandViewSet, basename="brand")
router.register("units", UnitViewSet, basename="unit")
router.register("attributes", AttributeDefinitionViewSet, basename="attribute")

urlpatterns = router.urls

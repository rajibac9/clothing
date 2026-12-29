"""
API v1 routes.

Business-module routes (products, sales, inventory, ...) are added here by
later phases, one `include()` per app, e.g.:

    path("products/", include("apps.products.urls")),

Phase 01 registers only the health check.
"""

from django.urls import include, path

from .views import HealthCheckView

urlpatterns = [
    path("health/", HealthCheckView.as_view(), name="health-check"),
    path("auth/", include("apps.accounts.urls")),
    path("", include("apps.tenants.urls")),
    path("", include("apps.roles.urls")),
    path("", include("apps.businesses.urls")),
    path("", include("apps.branches.urls")),
    path("", include("apps.warehouses.urls")),
    path("", include("apps.products.urls")),
    path("", include("apps.inventory.urls")),
    path("", include("apps.suppliers.urls")),
    path("", include("apps.purchasing.urls")),
    path("", include("apps.customers.urls")),
    path("", include("apps.sales.urls")),
    path("", include("apps.pos.urls")),
    path("", include("apps.payments.urls")),
    path("", include("apps.returns.urls")),
    path("", include("apps.expenses.urls")),
    path("", include("apps.accounting.urls")),
    path("", include("apps.employees.urls")),
    path("", include("apps.promotions.urls")),
    path("", include("apps.loyalty.urls")),
    path("", include("apps.reports.urls")),
    path("", include("apps.notifications.urls")),
    path("", include("apps.documents.urls")),
    path("", include("apps.settings.urls")),
    path("", include("apps.storefront.urls")),
    path("", include("apps.shipping.urls")),
    path("platform/", include("apps.platform_admin.urls")),
]

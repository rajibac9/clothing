from django.urls import path

from . import views

urlpatterns = [
    path("settings/business/", views.BusinessSettingsView.as_view(), name="settings-business"),
    path("settings/sales/", views.SalesSettingsView.as_view(), name="settings-sales"),
    path("settings/purchase/", views.PurchaseSettingsView.as_view(), name="settings-purchase"),
    path("settings/pos/", views.POSSettingsView.as_view(), name="settings-pos"),
    path("settings/tax/", views.TaxSettingsView.as_view(), name="settings-tax"),
    path("settings/documents/", views.DocumentSettingsView.as_view(), name="settings-documents"),
    path("settings/ecommerce/", views.EcommerceSettingsView.as_view(), name="settings-ecommerce"),
    path("settings/ecommerce/stores/", views.StoreListCreateView.as_view(), name="settings-store-list"),
    path("settings/ecommerce/stores/<uuid:store_id>/", views.StoreDetailView.as_view(), name="settings-store-detail"),
    path(
        "settings/ecommerce/stores/<uuid:store_id>/credentials/",
        views.StoreCredentialListCreateView.as_view(),
        name="settings-store-credentials",
    ),
    path(
        "settings/ecommerce/stores/<uuid:store_id>/credentials/<int:credential_id>/revoke/",
        views.StoreCredentialRevokeView.as_view(),
        name="settings-store-credential-revoke",
    ),
    path("settings/numbering/", views.DocumentPrefixView.as_view(), name="settings-numbering"),
    path("settings/currencies/", views.CurrencyListView.as_view(), name="settings-currencies"),
    path("settings/onboarding/", views.OnboardingStatusView.as_view(), name="settings-onboarding"),
    path("settings/preferences/", views.UserPreferenceView.as_view(), name="settings-preferences"),
]

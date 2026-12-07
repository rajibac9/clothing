from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import (
    AccountingAccountMappingViewSet,
    AccountingPeriodViewSet,
    AccountViewSet,
    BalanceSheetView,
    FiscalYearViewSet,
    GeneralLedgerView,
    JournalEntryViewSet,
    ProfitAndLossView,
    TrialBalanceView,
)

router = SimpleRouter()
router.register("accounting/accounts", AccountViewSet, basename="accounting-account")
router.register("accounting/fiscal-years", FiscalYearViewSet, basename="fiscal-year")
router.register("accounting/periods", AccountingPeriodViewSet, basename="accounting-period")
router.register("accounting/journals", JournalEntryViewSet, basename="journal-entry")
router.register("accounting/mappings", AccountingAccountMappingViewSet, basename="accounting-mapping")

urlpatterns = [
    path("accounting/reports/general-ledger/", GeneralLedgerView.as_view(), name="report-general-ledger"),
    path("accounting/reports/trial-balance/", TrialBalanceView.as_view(), name="report-trial-balance"),
    path("accounting/reports/profit-loss/", ProfitAndLossView.as_view(), name="report-profit-loss"),
    path("accounting/reports/balance-sheet/", BalanceSheetView.as_view(), name="report-balance-sheet"),
    path("", include(router.urls)),
]

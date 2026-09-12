"""
    GET /api/v1/reports/financial/profit-loss/
    GET /api/v1/reports/financial/balance-sheet/
    GET /api/v1/reports/financial/cash-flow/
    GET /api/v1/reports/financial/receivables/
    GET /api/v1/reports/financial/payables/
    GET /api/v1/reports/financial/tax/

All gated by `reports.financial.view` — the spec's own explicit "kept
separate, sensitive" resource (section 66) — never bundled with the
ordinary domain reports above.
"""

from ..params import resolve_period_from_request
from ..selectors.financial import accounts_payable_report, accounts_receivable_report, balance_sheet_report, cash_flow_report, profit_and_loss_report, tax_report, trial_balance_report
from .base import ReportAPIView


class ProfitAndLossView(ReportAPIView):
    permission_code = "reports.financial.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(profit_and_loss_report(tenant=request.tenant, business=self.business(request), period=period))


class BalanceSheetView(ReportAPIView):
    permission_code = "reports.financial.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(balance_sheet_report(business=self.business(request), period=period))


class TrialBalanceView(ReportAPIView):
    permission_code = "reports.financial.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(trial_balance_report(business=self.business(request), period=period))


class CashFlowView(ReportAPIView):
    permission_code = "reports.financial.view"

    def get(self, request):
        return self.ok(cash_flow_report())


class AccountsReceivableView(ReportAPIView):
    permission_code = "reports.financial.view"

    def get(self, request):
        return self.ok(accounts_receivable_report(tenant=request.tenant))


class AccountsPayableView(ReportAPIView):
    permission_code = "reports.financial.view"

    def get(self, request):
        return self.ok(accounts_payable_report(tenant=request.tenant))


class TaxReportView(ReportAPIView):
    permission_code = "reports.financial.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(tax_report(tenant=request.tenant, period=period))

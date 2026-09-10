"""
    GET /api/v1/accounting/reports/general-ledger/?account=<id>&date_from=&date_to=
    GET /api/v1/accounting/reports/trial-balance/?as_of_date=
    GET /api/v1/accounting/reports/profit-loss/?date_from=&date_to=
    GET /api/v1/accounting/reports/balance-sheet/?as_of_date=

Reports only ever read `JournalEntryLine` rows already scoped to the
request's own tenant/business — see services/reports.py's own docstring
for why POSTED+REVERSED (never DRAFT) is the correct ledger scope.
"""

from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..models import FiscalYear
from ..resolvers import resolve_account, resolve_business
from ..serializers import BalanceSheetSerializer, GeneralLedgerSerializer, ProfitAndLossSerializer, TrialBalanceSerializer
from ..services import balance_sheet, general_ledger, profit_and_loss, trial_balance


class GeneralLedgerView(SuccessEnvelopeMixin, APIView):
    def get_permissions(self):
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission("accounting.report.general_ledger")()]

    def get(self, request):
        account_id = request.query_params.get("account")
        if not account_id:
            raise ValidationError({"account": "This query parameter is required."})
        account = resolve_account(request.tenant, account_id)
        data = general_ledger(
            account=account,
            date_from=request.query_params.get("date_from") or None,
            date_to=request.query_params.get("date_to") or None,
        )
        return Response(GeneralLedgerSerializer(data).data)


class TrialBalanceView(SuccessEnvelopeMixin, APIView):
    def get_permissions(self):
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission("accounting.report.trial_balance")()]

    def get(self, request):
        business = resolve_business(request.tenant)
        data = trial_balance(business=business, as_of_date=request.query_params.get("as_of_date") or None)
        return Response(TrialBalanceSerializer(data).data)


class ProfitAndLossView(SuccessEnvelopeMixin, APIView):
    def get_permissions(self):
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission("accounting.report.profit_loss")()]

    def get(self, request):
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        if not date_from or not date_to:
            raise ValidationError({"date_from": "date_from and date_to are both required."})
        business = resolve_business(request.tenant)
        data = profit_and_loss(tenant=request.tenant, business=business, date_from=date_from, date_to=date_to)
        return Response(ProfitAndLossSerializer(data).data)


class BalanceSheetView(SuccessEnvelopeMixin, APIView):
    def get_permissions(self):
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission("accounting.report.balance_sheet")()]

    def get(self, request):
        business = resolve_business(request.tenant)
        current_fiscal_year = FiscalYear.objects.filter(business=business, is_current=True).first()
        data = balance_sheet(
            business=business, as_of_date=request.query_params.get("as_of_date") or None,
            current_fiscal_year=current_fiscal_year,
        )
        return Response(BalanceSheetSerializer(data).data)

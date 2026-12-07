"""
    POST /api/v1/loyalty/validate-redemption/

A stateless preview — validates and computes the redemption's currency
value WITHOUT posting anything to the ledger (spec section 31 — a
preview must never permanently deduct points).
"""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..resolvers import resolve_account
from ..serializers import ValidateRedemptionSerializer
from ..services import validate_redemption
from .earning_helpers import qualifying_spend_for_order, resolve_owned_sales_order


class ValidateRedemptionView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext, HasRBACPermission("loyalty.account.view")]

    def post(self, request):
        serializer = ValidateRedemptionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        account = resolve_account(request.tenant, data["account_id"])
        sales_order = resolve_owned_sales_order(request.tenant, account.customer_id, data.get("sales_order_id"))
        qualifying_spend = qualifying_spend_for_order(sales_order) if sales_order is not None else None

        redemption_value = validate_redemption(account=account, program=account.program, points=data["points"], order_qualifying_spend=qualifying_spend)
        return Response({"valid": True, "points": data["points"], "redemption_value": str(redemption_value), "currency": account.program.currency})

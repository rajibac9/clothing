"""
    GET  /api/v1/customers/{customer_id}/loyalty/          Summary for this customer's DEFAULT program
    POST /api/v1/customers/{customer_id}/loyalty/enroll/   {program_id?} — defaults to the business's
                                                            default active program if omitted

A safe, minimal customer-facing summary (spec section 49) — never the
raw ledger (that stays behind `loyalty.transaction.view` on the account's
own `/transactions/` action).
"""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext
from common.exceptions.exceptions import ApplicationError
from common.mixins import SuccessEnvelopeMixin

from ..models import LoyaltyAccount
from ..resolvers import resolve_business, resolve_customer, resolve_program
from ..serializers import LoyaltyAccountSerializer
from ..services import enroll_customer
from ..services.earning import default_active_program


class CustomerLoyaltySummaryView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext, HasRBACPermission("loyalty.account.view")]

    def get(self, request, customer_id=None):
        customer = resolve_customer(request.tenant, customer_id)
        business = resolve_business(request.tenant)
        program = default_active_program(business)
        if program is None:
            return Response({"enrolled": False, "reason": "No active loyalty program is configured for this business."})

        account = LoyaltyAccount.objects.filter(customer=customer, program=program).select_related("program", "current_tier").first()
        if account is None:
            return Response({"enrolled": False, "program_id": str(program.public_id), "program_name": program.name})

        data = LoyaltyAccountSerializer(account).data
        return Response({"enrolled": True, **data})


class CustomerLoyaltyEnrollView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext, HasRBACPermission("loyalty.account.create")]

    def post(self, request, customer_id=None):
        customer = resolve_customer(request.tenant, customer_id)
        business = resolve_business(request.tenant)
        program_id = request.data.get("program_id")
        if program_id:
            program = resolve_program(request.tenant, program_id)
        else:
            program = default_active_program(business)
            if program is None:
                raise ApplicationError("No active loyalty program is configured for this business.")

        account = enroll_customer(tenant=request.tenant, business=business, customer=customer, program=program, created_by=request.user)
        return Response(LoyaltyAccountSerializer(account).data, status=201)

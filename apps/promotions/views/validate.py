"""
    POST /api/v1/promotions/validate/

The one stateless preview endpoint (spec sections 28, 64) — recalculates
everything server-side from resolved Product/ProductVariant/Customer/
Branch records, exactly the same `evaluate_promotions()` the confirm-time
path uses, and NEVER consumes usage or requires a real SalesOrder. A
client-supplied `discount`/`final_price` anywhere in the request body is
simply not a field this serializer accepts — the response is the only
number that matters (spec section 2).

`override_promotion_ids`, if given, is silently ignored unless the
caller holds `promotions.promotion.override` — this is the one place
override is actually exercised (spec sections 55-56).
"""

from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.engine import has_permission
from apps.roles.permissions import HasRBACPermission
from apps.tenants.permissions import HasTenantContext
from common.mixins import SuccessEnvelopeMixin

from ..resolvers import resolve_branch, resolve_business, resolve_customer, resolve_product, resolve_variant
from ..serializers import AppliedPromotionOutputSerializer, RejectedPromotionOutputSerializer, ValidatePromotionsInputSerializer
from ..services import preview_promotions


class _OverrideInputSerializer(ValidatePromotionsInputSerializer):
    override_promotion_ids = serializers.ListField(child=serializers.UUIDField(), required=False, default=list)


class ValidatePromotionsView(SuccessEnvelopeMixin, APIView):
    permission_classes = [IsAuthenticated, HasTenantContext, HasRBACPermission("promotions.promotion.view")]

    def post(self, request):
        serializer = _OverrideInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        tenant = request.tenant
        business = resolve_business(tenant)
        raw_lines = [
            {"product": resolve_product(tenant, str(line["product_id"])), "variant": resolve_variant(tenant, str(line["variant_id"]) if line.get("variant_id") else None), "quantity": line["quantity"]}
            for line in data["lines"]
        ]
        customer = resolve_customer(tenant, str(data["customer_id"]) if data.get("customer_id") else None)
        branch = resolve_branch(tenant, str(data["branch_id"]) if data.get("branch_id") else None)
        currency = data.get("currency") or tenant.currency

        override_ids = []
        if data.get("override_promotion_ids") and has_permission(request.user, tenant, "promotions.promotion.override"):
            from ..models import Promotion

            override_ids = list(
                Promotion.objects.for_tenant(tenant).filter(public_id__in=data["override_promotion_ids"]).values_list("pk", flat=True)
            )

        result = preview_promotions(
            business=business,
            raw_lines=raw_lines,
            customer=customer,
            branch=branch,
            channel=data["channel"],
            coupon_code=data.get("coupon_code") or None,
            currency=currency,
            override_promotion_ids=override_ids,
        )

        return Response(
            {
                "applied_promotions": AppliedPromotionOutputSerializer(result.applied, many=True).data,
                "rejected_promotions": RejectedPromotionOutputSerializer(result.rejected, many=True).data,
                "total_discount": str(result.total_discount),
                "final_subtotal": str(result.final_subtotal),
                "currency": currency,
            }
        )

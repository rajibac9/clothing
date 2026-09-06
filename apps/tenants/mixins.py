"""
Reusable view-layer mixin for FUTURE tenant-owned resources. Nothing in
Phase 02 itself uses this yet — there are no tenant-owned business models
until a later phase — but this is the pattern every one of them should
follow.
"""


class TenantScopedQuerySetMixin:
    """
    Scopes a ViewSet's queryset to `request.tenant` and stamps it onto
    newly created objects. Pair with HasTenantContext in
    `permission_classes` so `request.tenant` is guaranteed to be set
    before `get_queryset()` runs — DRF checks permissions before it
    calls into a view's queryset/object logic, so the ordering is safe.

    Usage (once a tenant-owned model exists):

        class ProductViewSet(TenantScopedQuerySetMixin, viewsets.ModelViewSet):
            queryset = Product.objects.all()
            permission_classes = [IsAuthenticated, HasTenantContext]
            serializer_class = ProductSerializer

    This makes `Product.objects.all()` — unscoped by construction — safe
    to write at the class level: TenantScopedQuerySetMixin narrows it to
    the current tenant before any request ever sees it, precisely so a
    future author doesn't have to remember to call `.for_tenant(...)` by
    hand in every view.
    """

    def get_queryset(self):
        return super().get_queryset().for_tenant(self.request.tenant)

    def perform_create(self, serializer):
        serializer.save(tenant=self.request.tenant)

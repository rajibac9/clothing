"""
    GET/POST         /api/v1/products/            ?category=<id> ?brand=<id> ?status= ?sku= ?barcode= ?search= ?ordering=
    GET/PATCH/DELETE /api/v1/products/{id}/        DELETE = archive (status -> ARCHIVED), never a hard delete
    POST             /api/v1/products/{id}/activate/
    POST             /api/v1/products/{id}/deactivate/
    GET/POST         /api/v1/products/{id}/images/
    PATCH/DELETE     /api/v1/products/{id}/images/{image_id}/
    POST             /api/v1/products/{id}/images/{image_id}/set-primary/
    GET              /api/v1/products/{id}/variants/    (Phase 07 — read-only; write via /api/v1/variants/)

`?is_active=` is deliberately NOT a product filter — Product has no
`is_active` field (see models/choices.py's ProductStatus docstring for
why); use `?status=active` instead.
"""

from django.shortcuts import get_object_or_404
from rest_framework import filters, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.mixins import SuccessEnvelopeMixin

from apps.roles.permissions import HasRBACPermission
from apps.tenants.mixins import TenantScopedQuerySetMixin
from apps.tenants.permissions import HasTenantContext

from ..models import AttributeDefinition, Brand, Category, Product, ProductImage, Unit
from ..serializers import (
    BulkVariantCreateInputSerializer,
    BulkVariantPreviewInputSerializer,
    ProductCreateSerializer,
    ProductImageDetailsSerializer,
    ProductImageSerializer,
    ProductSerializer,
    ProductUpdateSerializer,
    ProductVariantSerializer,
)
from ..services import (
    ProductService,
    assign_missing_barcodes,
    bulk_create_variants,
    bulk_delete_variants,
    get_product_variant_matrix,
    preview_bulk_variants,
)


class ProductViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = (
        Product.objects.select_related("tenant", "category", "brand", "unit")
        .prefetch_related("images", "attribute_values__attribute")
        .all()
    )
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["name", "sku", "barcode"]  # Phase 06 spec section 48
    ordering_fields = ["name", "created_at", "selling_price", "sku"]  # allowlist — spec section 50
    ordering = ["name"]

    def get_serializer_class(self):
        if self.action == "create":
            return ProductCreateSerializer
        if self.action in ("update", "partial_update"):
            return ProductUpdateSerializer
        return ProductSerializer

    def get_permissions(self):
        code = {
            "create": "products.product.create",
            "update": "products.product.update",
            "partial_update": "products.product.update",
            "destroy": "products.product.archive",
            "activate": "products.product.activate",
            "deactivate": "products.product.archive",
            "images": "products.media.manage",
            "upload_image": "products.media.manage",
            "image_detail": "products.media.manage",
            "set_primary_image": "products.media.manage",
            "matrix": "products.product.view",
            "bulk_preview_variants": "products.variant.create",
            "bulk_create_variants_action": "products.variant.create",
            "bulk_delete_variants_action": "products.variant.archive",
            "generate_barcodes": "products.variant.update",
            "suppliers": "suppliers.product.view",  # Phase 09 — a different gate than plain product visibility
        }.get(self.action, "products.product.view")
        permission_classes = [IsAuthenticated(), HasTenantContext()]
        # GET on the images sub-resource only needs product view, not media management.
        if self.action == "images" and self.request.method == "GET":
            code = "products.product.view"
        permission_classes.append(HasRBACPermission(code)())
        return permission_classes

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("category"):
            queryset = queryset.filter(category__public_id=params["category"])
        if params.get("brand"):
            queryset = queryset.filter(brand__public_id=params["brand"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("sku"):
            queryset = queryset.filter(sku__iexact=params["sku"])
        if params.get("barcode"):
            queryset = queryset.filter(barcode=params["barcode"])
        return queryset

    # -- Relation resolution (never trust a client-supplied id blindly) ----

    def _resolve(self, model, tenant, public_id, *, allow_system=False):
        """Never trust a client-supplied id blindly (Phase 06 spec
        section 43): looks the object up AND verifies it belongs to the
        current tenant (or is a system row, for Unit) in one place —
        anything else 404s rather than silently attaching a foreign
        object to this tenant's product."""
        if public_id is None:
            return None
        obj = get_object_or_404(model, public_id=public_id)
        owner_ok = obj.tenant_id == tenant.id or (allow_system and obj.tenant_id is None)
        if not owner_ok:
            from django.http import Http404

            raise Http404
        return obj

    def _resolve_attributes(self, tenant, attribute_inputs):
        resolved = []
        for item in attribute_inputs:
            attribute = get_object_or_404(AttributeDefinition, tenant=tenant, code=item["attribute_code"])
            resolved.append({"attribute": attribute, "value": item["value"]})
        return resolved

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        tenant = request.tenant

        category = self._resolve(Category, tenant, data.pop("category_id", None))
        brand = self._resolve(Brand, tenant, data.pop("brand_id", None))
        unit = self._resolve(Unit, tenant, data.pop("unit_id", None), allow_system=True)
        attribute_inputs = self._resolve_attributes(tenant, data.pop("attributes", []))

        product = ProductService.create_product(
            tenant=tenant, category=category, brand=brand, unit=unit, attributes=attribute_inputs, **data
        )
        return Response(ProductSerializer(product, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        product = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        tenant = product.tenant

        update_kwargs = data
        if "category_id" in data:
            update_kwargs["category"] = self._resolve(Category, tenant, update_kwargs.pop("category_id"))
        if "brand_id" in data:
            update_kwargs["brand"] = self._resolve(Brand, tenant, update_kwargs.pop("brand_id"))
        if "unit_id" in data:
            update_kwargs["unit"] = self._resolve(Unit, tenant, update_kwargs.pop("unit_id"), allow_system=True)
        if "attributes" in data:
            update_kwargs["attributes"] = self._resolve_attributes(tenant, update_kwargs["attributes"])

        product = ProductService.update_product(product=product, **update_kwargs)
        return Response(ProductSerializer(product, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        """Archives rather than deleting the row (Phase 06 spec section
        12) — future inventory/sales records will need this to still exist."""
        product = self.get_object()
        ProductService.archive_product(product=product)
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        product = self.get_object()
        product = ProductService.activate_product(product=product)
        return Response(ProductSerializer(product, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def deactivate(self, request, public_id=None):
        product = self.get_object()
        product = ProductService.deactivate_product(product=product)
        return Response(ProductSerializer(product, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["get", "post"])
    def images(self, request, public_id=None):
        product = self.get_object()
        if request.method == "GET":
            return Response(ProductImageSerializer(product.images.all(), many=True).data)

        serializer = ProductImageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        image = ProductService.add_image(
            product=product,
            image_url=serializer.validated_data["image_url"],
            alt_text=serializer.validated_data.get("alt_text", ""),
            sort_order=serializer.validated_data.get("sort_order", 0),
            role=serializer.validated_data["role"],
        )
        return Response(ProductImageSerializer(image).data, status=201)

    @action(detail=True, methods=["post"], url_path="images/upload", parser_classes=[MultiPartParser, FormParser])
    def upload_image(self, request, public_id=None):
        """Phase 23's own upload path — `POST /api/v1/products/{id}/images/upload/`,
        multipart (`file`, optional `alt_text`/`sort_order`/`role`), alongside
        the unchanged JSON `image_url` path above (spec sections 15, 56)."""
        product = self.get_object()
        uploaded_file = request.data.get("file")
        if uploaded_file is None:
            raise ValidationError({"file": "This field is required."})
        # Form fields arrive as text; a blank one means "not given".
        given = {k: request.data[k] for k in ("alt_text", "sort_order", "role") if request.data.get(k) not in (None, "")}
        details = ProductImageDetailsSerializer(data=given)
        details.is_valid(raise_exception=True)
        image = ProductService.add_image_file(
            product=product, uploaded_by=request.user, uploaded_file=uploaded_file, **details.validated_data
        )
        return Response(ProductImageSerializer(image).data, status=201)

    @action(detail=True, methods=["patch", "delete"], url_path="images/(?P<image_id>[0-9]+)")
    def image_detail(self, request, public_id=None, image_id=None):
        product = self.get_object()
        image = get_object_or_404(ProductImage, pk=image_id, product=product)
        if request.method == "PATCH":
            serializer = ProductImageDetailsSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            image = ProductService.update_image(product=product, image=image, **serializer.validated_data)
            return Response(ProductImageSerializer(image).data)
        ProductService.remove_image(product=product, image=image)
        return Response(status=204)

    @action(detail=True, methods=["post"], url_path="images/(?P<image_id>[0-9]+)/set-primary")
    def set_primary_image(self, request, public_id=None, image_id=None):
        product = self.get_object()
        image = get_object_or_404(ProductImage, pk=image_id, product=product)
        image = ProductService.set_primary_image(product=product, image=image)
        return Response(ProductImageSerializer(image).data)

    @action(detail=True, methods=["get"])
    def variants(self, request, public_id=None):
        """Read-only (Phase 07 spec section 49) — create/update/delete a
        variant via /api/v1/variants/ instead, which is where ownership,
        SKU/barcode, and combination validation actually live."""
        product = self.get_object()
        queryset = product.variants.select_related("product").prefetch_related(
            "images", "attribute_values__attribute", "attribute_values__option"
        )
        page = self.paginate_queryset(queryset)
        serializer = ProductVariantSerializer(page, many=True, context=self.get_serializer_context())
        return self.get_paginated_response(serializer.data)

    @action(detail=True, methods=["get"])
    def matrix(self, request, public_id=None):
        """
        GET /api/v1/products/{id}/matrix/?warehouse=<uuid>&branch=<uuid>
        Returns the 2D Size x Color (or generic attribute) matrix and
        variant list enriched with warehouse stock balances.
        """
        from apps.branches.models import Branch
        from apps.roles.engine import has_permission
        from apps.warehouses.models import Warehouse

        product = self.get_object()
        warehouse_id = request.query_params.get("warehouse")
        branch_id = request.query_params.get("branch")

        warehouse = (
            get_object_or_404(Warehouse.objects.for_tenant(request.tenant), public_id=warehouse_id)
            if warehouse_id
            else None
        )
        branch = (
            get_object_or_404(Branch.objects.for_tenant(request.tenant), public_id=branch_id)
            if branch_id
            else None
        )
        can_view_cost = has_permission(request.user, request.tenant, "products.product_cost.view")
        data = get_product_variant_matrix(
            product=product,
            warehouse=warehouse,
            branch=branch,
            can_view_cost=can_view_cost,
        )
        return Response(data)

    @action(detail=True, methods=["post"], url_path="variants/bulk-preview")
    def bulk_preview_variants(self, request, public_id=None):
        """
        POST /api/v1/products/{id}/variants/bulk-preview/
        Previews Cartesian variant combinations with auto-generated SKUs,
        barcodes, and conflict detection before committing to the database.
        """
        product = self.get_object()
        serializer = BulkVariantPreviewInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        preview = preview_bulk_variants(product=product, **serializer.validated_data)
        return Response(preview)

    @action(detail=True, methods=["post"], url_path="variants/bulk-create")
    def bulk_create_variants_action(self, request, public_id=None):
        """
        POST /api/v1/products/{id}/variants/bulk-create/
        Transactionally creates multiple variants, initializes InventoryItem
        rows, and optionally sets opening stock and reorder_level for a
        selected warehouse.
        """
        from apps.roles.engine import has_permission
        from apps.warehouses.models import Warehouse

        product = self.get_object()
        serializer = BulkVariantCreateInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)

        warehouse_id = data.pop("warehouse_id", None)
        warehouse = None
        if warehouse_id:
            warehouse = get_object_or_404(Warehouse.objects.for_tenant(request.tenant), public_id=warehouse_id)
            has_opening = any((item.get("opening_stock") or 0) > 0 for item in data["items"])
            if has_opening and not has_permission(request.user, request.tenant, "inventory.stock.open"):
                from rest_framework.exceptions import PermissionDenied

                raise PermissionDenied("You do not have permission to record opening stock.")

        result = bulk_create_variants(
            product=product,
            items=data["items"],
            warehouse=warehouse,
            actor=request.user,
            auto_generate_barcodes=data.get("auto_generate_barcodes", False),
            skip_existing=data.get("skip_existing", True),
        )
        return Response(
            {
                "created_count": result["created_count"],
                "skipped_count": result["skipped_count"],
                "variants": ProductVariantSerializer(
                    result["variants"], many=True, context=self.get_serializer_context()
                ).data,
            },
            status=201,
        )

    @action(detail=True, methods=["post"], url_path="variants/bulk-delete")
    def bulk_delete_variants_action(self, request, public_id=None):
        """
        POST /api/v1/products/{id}/variants/bulk-delete/
        Deletes selected variants (`variant_ids`: list[uuid]) or all variants
        of the product (`delete_all`: true). Unreferenced variants are hard-deleted;
        variants with ledger history are archived with freed SKU/barcode/combination.
        """
        product = self.get_object()
        data = request.data or {}
        variant_ids = data.get("variant_ids")
        delete_all = bool(data.get("delete_all", False))
        result = bulk_delete_variants(
            product=product,
            variant_ids=variant_ids,
            delete_all=delete_all,
        )
        return Response(result)

    @action(detail=True, methods=["post"], url_path="generate-barcodes")
    def generate_barcodes(self, request, public_id=None):
        """
        POST /api/v1/products/{id}/generate-barcodes/
        Generates unique 13-digit barcodes for any variants of this product
        (or the product itself if simple) that currently have a blank barcode.
        """
        product = self.get_object()
        variant_ids = (request.data or {}).get("variant_ids") or None
        result = assign_missing_barcodes(tenant=request.tenant, product=product, variant_ids=variant_ids)
        return Response(result)

    @action(detail=True, methods=["get"])
    def suppliers(self, request, public_id=None):
        """Read-only (Phase 09 spec section 33) — create/update/delete a
        supplier-product relationship via /api/v1/supplier-products/
        instead. Deferred import: apps.products deliberately has no
        module-level dependency on apps.suppliers (a later-phase app),
        only this one narrow, lazily-imported read path."""
        from apps.suppliers.serializers import SupplierProductSerializer

        product = self.get_object()
        queryset = product.supplier_products.filter(variant__isnull=True).select_related("supplier", "product")
        page = self.paginate_queryset(queryset)
        serializer = SupplierProductSerializer(page, many=True, context=self.get_serializer_context())
        return self.get_paginated_response(serializer.data)

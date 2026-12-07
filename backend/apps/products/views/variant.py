"""
    GET/POST         /api/v1/variants/            ?product=<id> ?sku= ?barcode= ?status= ?search= ?ordering=
    GET/PATCH/DELETE /api/v1/variants/{id}/        DELETE archives, never a hard delete (consistent with Product)
    POST             /api/v1/variants/{id}/activate/
    POST             /api/v1/variants/{id}/deactivate/
    GET/POST         /api/v1/variants/{id}/images/
    DELETE           /api/v1/variants/{id}/images/{image_id}/
    POST             /api/v1/variants/{id}/images/{image_id}/set-primary/

`product` on create/update is fixed at creation and never reassignable
(Phase 07 spec section 66) — there is deliberately no way to PATCH a
variant's product.
"""

from django.http import HttpResponse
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

from ..models import AttributeDefinition, AttributeOption, Product, ProductVariant, ProductVariantImage
from ..serializers import (
    BarcodeLabelsInputSerializer,
    ProductVariantCreateSerializer,
    ProductVariantImageSerializer,
    ProductVariantSerializer,
    ProductVariantUpdateSerializer,
)
from ..services import (
    LABEL_TEMPLATES,
    ProductVariantService,
    assign_missing_barcodes,
    build_barcode_label_items,
    delete_or_archive_variant,
    render_barcode_labels_pdf,
)


class ProductVariantViewSet(
    TenantScopedQuerySetMixin,
    SuccessEnvelopeMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = (
        ProductVariant.objects.select_related("product", "product__tenant")
        .prefetch_related("images", "attribute_values__attribute", "attribute_values__option")
        .all()
    )
    lookup_field = "public_id"
    lookup_value_regex = "[0-9a-fA-F-]{36}"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["sku", "barcode", "product__name"]  # Phase 07 spec section 51
    ordering_fields = ["sku", "created_at", "selling_price"]
    ordering = ["sku"]

    def get_serializer_class(self):
        if self.action == "create":
            return ProductVariantCreateSerializer
        if self.action in ("update", "partial_update"):
            return ProductVariantUpdateSerializer
        return ProductVariantSerializer

    def finalize_response(self, request, response, *args, **kwargs):
        if isinstance(response, HttpResponse) and not hasattr(response, "data"):
            return response
        return super().finalize_response(request, response, *args, **kwargs)

    def get_permissions(self):
        code = {
            "create": "products.variant.create",
            "update": "products.variant.update",
            "partial_update": "products.variant.update",
            "destroy": "products.variant.archive",
            "activate": "products.variant.activate",
            "deactivate": "products.variant.archive",
            "images": "products.variant_media.manage",
            "upload_image": "products.variant_media.manage",
            "remove_image": "products.variant_media.manage",
            "set_primary_image": "products.variant_media.manage",
            "generate_barcodes": "products.variant.update",
            "barcode_labels": "products.variant.view",
            "barcode_templates": "products.variant.view",
            "suppliers": "suppliers.product.view",  # Phase 09
        }.get(self.action, "products.variant.view")
        if self.action == "images" and self.request.method == "GET":
            code = "products.variant.view"
        return [IsAuthenticated(), HasTenantContext(), HasRBACPermission(code)()]

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("product"):
            queryset = queryset.filter(product__public_id=params["product"])
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("sku"):
            queryset = queryset.filter(sku__iexact=params["sku"])
        if params.get("barcode"):
            queryset = queryset.filter(barcode=params["barcode"])
        return queryset

    # -- Relation resolution --------------------------------------------

    def _resolve_product(self, request, product_id):
        """Never trust a client-supplied product id blindly (Phase 07
        spec section 46): looked up AND verified to belong to the
        current tenant in one place."""
        return get_object_or_404(Product, public_id=product_id, tenant=request.tenant)

    def _resolve_attribute_pairs(self, tenant, attribute_inputs):
        pairs = []
        for item in attribute_inputs:
            attribute = get_object_or_404(AttributeDefinition, tenant=tenant, code=item["attribute_code"])
            option = get_object_or_404(AttributeOption, attribute=attribute, code=item["option_code"])
            pairs.append((attribute, option))
        return pairs

    def create(self, request, *args, **kwargs):
        product_id = request.data.get("product_id")
        if not product_id:
            from rest_framework.exceptions import ValidationError

            raise ValidationError({"product_id": "This field is required."})
        product = self._resolve_product(request, product_id)

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        attribute_pairs = self._resolve_attribute_pairs(product.tenant, data.pop("attributes", []))

        variant = ProductVariantService.create_variant(product=product, attribute_pairs=attribute_pairs, **data)
        return Response(ProductVariantSerializer(variant, context=self.get_serializer_context()).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        variant = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)

        if "attributes" in data:
            data["attribute_pairs"] = self._resolve_attribute_pairs(variant.product.tenant, data.pop("attributes"))

        variant = ProductVariantService.update_variant(variant=variant, **data)
        return Response(ProductVariantSerializer(variant, context=self.get_serializer_context()).data)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        variant = self.get_object()
        if str(request.query_params.get("permanent", "")).lower() in ("true", "1", "yes"):
            delete_or_archive_variant(variant=variant)
        else:
            ProductVariantService.archive_variant(variant=variant)
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def activate(self, request, public_id=None):
        variant = self.get_object()
        variant = ProductVariantService.activate_variant(variant=variant)
        return Response(ProductVariantSerializer(variant, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def deactivate(self, request, public_id=None):
        variant = self.get_object()
        variant = ProductVariantService.deactivate_variant(variant=variant)
        return Response(ProductVariantSerializer(variant, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["get", "post"])
    def images(self, request, public_id=None):
        variant = self.get_object()
        if request.method == "GET":
            return Response(ProductVariantImageSerializer(variant.images.all(), many=True).data)

        serializer = ProductVariantImageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        image = ProductVariantService.add_image(
            variant=variant,
            image_url=serializer.validated_data["image_url"],
            alt_text=serializer.validated_data.get("alt_text", ""),
            sort_order=serializer.validated_data.get("sort_order", 0),
        )
        return Response(ProductVariantImageSerializer(image).data, status=201)

    @action(detail=True, methods=["post"], url_path="images/upload", parser_classes=[MultiPartParser, FormParser])
    def upload_image(self, request, public_id=None):
        """Phase 23's own upload path — mirrors `ProductViewSet.upload_image` exactly."""
        variant = self.get_object()
        uploaded_file = request.data.get("file")
        if uploaded_file is None:
            raise ValidationError({"file": "This field is required."})
        image = ProductVariantService.add_image_file(
            variant=variant, uploaded_by=request.user, uploaded_file=uploaded_file,
            alt_text=request.data.get("alt_text", ""), sort_order=int(request.data.get("sort_order", 0) or 0),
        )
        return Response(ProductVariantImageSerializer(image).data, status=201)

    @action(detail=True, methods=["delete"], url_path="images/(?P<image_id>[0-9]+)")
    def remove_image(self, request, public_id=None, image_id=None):
        variant = self.get_object()
        image = get_object_or_404(ProductVariantImage, pk=image_id, variant=variant)
        ProductVariantService.remove_image(variant=variant, image=image)
        return Response(status=204)

    @action(detail=True, methods=["post"], url_path="images/(?P<image_id>[0-9]+)/set-primary")
    def set_primary_image(self, request, public_id=None, image_id=None):
        variant = self.get_object()
        image = get_object_or_404(ProductVariantImage, pk=image_id, variant=variant)
        image = ProductVariantService.set_primary_image(variant=variant, image=image)
        return Response(ProductVariantImageSerializer(image).data)

    @action(detail=True, methods=["get"])
    def suppliers(self, request, public_id=None):
        """Read-only (Phase 09 spec section 33). Deferred import — see
        ProductViewSet.suppliers's docstring for why."""
        from apps.suppliers.serializers import SupplierProductSerializer

        variant = self.get_object()
        queryset = variant.supplier_products.select_related("supplier", "product")
        page = self.paginate_queryset(queryset)
        serializer = SupplierProductSerializer(page, many=True, context=self.get_serializer_context())
        return self.get_paginated_response(serializer.data)

    @action(detail=False, methods=["get"], url_path="barcode-templates")
    def barcode_templates(self, request):
        templates = [{"id": key, **meta} for key, meta in LABEL_TEMPLATES.items()]
        return Response({"templates": templates})

    @action(detail=False, methods=["post"], url_path="generate-barcodes")
    def generate_barcodes(self, request):
        """
        POST /api/v1/variants/generate-barcodes/
        Generates tenant-unique 13-digit barcodes for any specified
        variant_ids (or product_id) that currently have a blank barcode.
        """
        variant_ids = (request.data or {}).get("variant_ids") or None
        product_id = (request.data or {}).get("product_id") or None
        product = self._resolve_product(request, product_id) if product_id else None
        result = assign_missing_barcodes(tenant=request.tenant, product=product, variant_ids=variant_ids)
        return Response(result)

    @action(detail=False, methods=["post"], url_path="barcode-labels")
    def barcode_labels(self, request):
        """
        POST /api/v1/variants/barcode-labels/
        Generates printable barcode labels (either as a downloadable PDF
        stream when `output_format="pdf"` or as JSON preview items when
        `output_format="json"`).
        """
        serializer = BarcodeLabelsInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        label_items = build_barcode_label_items(
            tenant=request.tenant,
            items=data["items"],
            auto_assign_missing=data["auto_assign_missing"],
        )

        if data["output_format"] == "json":
            return Response(
                {
                    "template": data["template"],
                    "total_labels": sum(i["quantity"] for i in label_items),
                    "items": label_items,
                }
            )

        pdf_bytes = render_barcode_labels_pdf(
            label_items=label_items,
            template=data["template"],
            include_store_name=data["include_store_name"],
            include_price=data["include_price"],
            include_sku=data["include_sku"],
            include_attributes=data["include_attributes"],
        )
        response = HttpResponse(pdf_bytes, content_type="application/pdf")
        response["Content-Disposition"] = f'inline; filename="barcode-labels-{data["template"]}.pdf"'
        return response

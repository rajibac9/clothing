import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type {
  AttributeDefinition,
  AttributeOption,
  BarcodeLabelPreviewItem,
  Brand,
  BulkVariantCreateItemInput,
  BulkVariantPreviewResponse,
  Category,
  Product,
  ProductCreateInput,
  ImageRole,
  ProductImage,
  ProductVariant,
  ProductVariantMatrix,
  Unit,
} from "@/types/products";

export const productsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Product>> {
    const res = await apiClient.get<PaginatedResponse<Product>>("/products/", { params });
    return res.data;
  },
  async get(id: string): Promise<Product> {
    const res = await apiClient.get<SuccessEnvelope<Product>>(`/products/${id}/`);
    return res.data.data;
  },
  async create(payload: ProductCreateInput): Promise<Product> {
    const res = await apiClient.post<SuccessEnvelope<Product>>("/products/", payload);
    return res.data.data;
  },
  async update(id: string, payload: Partial<ProductCreateInput>): Promise<Product> {
    const res = await apiClient.patch<SuccessEnvelope<Product>>(`/products/${id}/`, payload);
    return res.data.data;
  },
  async activate(id: string): Promise<Product> {
    const res = await apiClient.post<SuccessEnvelope<Product>>(`/products/${id}/activate/`);
    return res.data.data;
  },
  async deactivate(id: string): Promise<Product> {
    const res = await apiClient.post<SuccessEnvelope<Product>>(`/products/${id}/deactivate/`);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/products/${id}/`);
  },
  async listImages(productId: string): Promise<ProductImage[]> {
    const res = await apiClient.get<SuccessEnvelope<ProductImage[]>>(`/products/${productId}/images/`);
    return res.data.data;
  },
  async uploadImage(
    productId: string,
    file: File,
    options?: { alt_text?: string; sort_order?: number },
  ): Promise<ProductImage> {
    const formData = new FormData();
    formData.append("file", file);
    if (options?.alt_text) formData.append("alt_text", options.alt_text);
    if (options?.sort_order !== undefined) formData.append("sort_order", String(options.sort_order));
    const res = await apiClient.post<SuccessEnvelope<ProductImage>>(
      `/products/${productId}/images/upload/`,
      formData,
      { headers: { "Content-Type": "multipart/form-data" } },
    );
    return res.data.data;
  },
  async addImageUrl(
    productId: string,
    payload: { image_url: string; alt_text?: string; sort_order?: number },
  ): Promise<ProductImage> {
    const res = await apiClient.post<SuccessEnvelope<ProductImage>>(`/products/${productId}/images/`, payload);
    return res.data.data;
  },
  async setPrimaryImage(productId: string, imageId: number): Promise<ProductImage> {
    const res = await apiClient.post<SuccessEnvelope<ProductImage>>(
      `/products/${productId}/images/${imageId}/set-primary/`,
    );
    return res.data.data;
  },
  async updateImage(productId: string, imageId: number, payload: { role: ImageRole }): Promise<ProductImage> {
    const res = await apiClient.patch<SuccessEnvelope<ProductImage>>(`/products/${productId}/images/${imageId}/`, payload);
    return res.data.data;
  },
  async removeImage(productId: string, imageId: number): Promise<void> {
    await apiClient.delete(`/products/${productId}/images/${imageId}/`);
  },
  async getMatrix(
    productId: string,
    params?: { warehouse?: string; branch?: string },
  ): Promise<ProductVariantMatrix> {
    const res = await apiClient.get<SuccessEnvelope<ProductVariantMatrix>>(`/products/${productId}/matrix/`, {
      params,
    });
    return res.data.data;
  },
  async bulkPreviewVariants(
    productId: string,
    payload: {
      attribute_selections: { attribute_id: string; option_ids: string[] }[];
      sku_prefix?: string;
      default_cost_price?: string | null;
      default_selling_price?: string | null;
      default_compare_at_price?: string | null;
      auto_generate_barcodes?: boolean;
    },
  ): Promise<BulkVariantPreviewResponse> {
    const res = await apiClient.post<SuccessEnvelope<BulkVariantPreviewResponse>>(
      `/products/${productId}/variants/bulk-preview/`,
      payload,
    );
    return res.data.data;
  },
  async bulkCreateVariants(
    productId: string,
    payload: {
      items: BulkVariantCreateItemInput[];
      warehouse_id?: string | null;
      auto_generate_barcodes?: boolean;
      skip_existing?: boolean;
    },
  ): Promise<{ created_count: number; skipped_count: number; variants: ProductVariant[] }> {
    const res = await apiClient.post<
      SuccessEnvelope<{ created_count: number; skipped_count: number; variants: ProductVariant[] }>
    >(`/products/${productId}/variants/bulk-create/`, payload);
    return res.data.data;
  },
  async generateBarcodes(
    productId: string,
    variantIds?: string[],
  ): Promise<{ updated_variants_count: number; updated_product: boolean }> {
    const res = await apiClient.post<
      SuccessEnvelope<{ updated_variants_count: number; updated_product: boolean }>
    >(`/products/${productId}/generate-barcodes/`, { variant_ids: variantIds });
    return res.data.data;
  },
  async bulkDeleteVariants(
    productId: string,
    payload: { variant_ids?: string[]; delete_all?: boolean },
  ): Promise<{
    deleted_count: number;
    hard_deleted_count: number;
    archived_count: number;
    remaining_variants_count: number;
  }> {
    const res = await apiClient.post<
      SuccessEnvelope<{
        deleted_count: number;
        hard_deleted_count: number;
        archived_count: number;
        remaining_variants_count: number;
      }>
    >(`/products/${productId}/variants/bulk-delete/`, payload);
    return res.data.data;
  },
};

export const categoriesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Category>> {
    const res = await apiClient.get<PaginatedResponse<Category>>("/categories/", { params });
    return res.data;
  },
  async create(payload: {
    name: string;
    description?: string;
    parent_id?: string | null;
    sort_order?: number;
  }): Promise<Category> {
    const res = await apiClient.post<SuccessEnvelope<Category>>("/categories/", payload);
    return res.data.data;
  },
  async update(
    id: string,
    payload: Partial<{
      name: string;
      description: string;
      parent_id: string | null;
      sort_order: number;
      is_active: boolean;
    }>,
  ): Promise<Category> {
    const res = await apiClient.patch<SuccessEnvelope<Category>>(`/categories/${id}/`, payload);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/categories/${id}/`);
  },
  async seedClothingPresets(): Promise<Category[]> {
    const res = await apiClient.post<SuccessEnvelope<{ categories: Category[] }>>("/categories/seed-clothing-presets/");
    return res.data.data.categories;
  },
};

export const brandsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Brand>> {
    const res = await apiClient.get<PaginatedResponse<Brand>>("/brands/", { params });
    return res.data;
  },
  async create(payload: { name: string; description?: string; website?: string; logo?: string }): Promise<Brand> {
    const res = await apiClient.post<SuccessEnvelope<Brand>>("/brands/", payload);
    return res.data.data;
  },
  async update(
    id: string,
    payload: Partial<{ name: string; description: string; website: string; logo: string; is_active: boolean }>,
  ): Promise<Brand> {
    const res = await apiClient.patch<SuccessEnvelope<Brand>>(`/brands/${id}/`, payload);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/brands/${id}/`);
  },
};

export const unitsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Unit>> {
    const res = await apiClient.get<PaginatedResponse<Unit>>("/units/", { params });
    return res.data;
  },
  async create(payload: { name: string; code: string; symbol?: string; decimal_precision?: number }): Promise<Unit> {
    const res = await apiClient.post<SuccessEnvelope<Unit>>("/units/", payload);
    return res.data.data;
  },
  async update(
    id: string,
    payload: Partial<{ name: string; symbol: string; decimal_precision: number; is_active: boolean }>,
  ): Promise<Unit> {
    const res = await apiClient.patch<SuccessEnvelope<Unit>>(`/units/${id}/`, payload);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/units/${id}/`);
  },
};

export const attributesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<AttributeDefinition>> {
    const res = await apiClient.get<PaginatedResponse<AttributeDefinition>>("/attributes/", { params });
    return res.data;
  },
  async create(payload: {
    name: string;
    code?: string;
    data_type: "text" | "number" | "boolean" | "date" | "choice";
    choices?: string[];
    is_variant_attribute?: boolean;
    is_filterable?: boolean;
  }): Promise<AttributeDefinition> {
    const res = await apiClient.post<SuccessEnvelope<AttributeDefinition>>("/attributes/", payload);
    return res.data.data;
  },
  async update(
    id: string,
    payload: Partial<{
      name: string;
      choices: string[];
      is_variant_attribute: boolean;
      is_filterable: boolean;
      is_active: boolean;
    }>,
  ): Promise<AttributeDefinition> {
    const res = await apiClient.patch<SuccessEnvelope<AttributeDefinition>>(`/attributes/${id}/`, payload);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/attributes/${id}/`);
  },
  async seedRetailPresets(): Promise<AttributeDefinition[]> {
    const res = await apiClient.post<SuccessEnvelope<{ attributes: AttributeDefinition[] }>>(
      "/attributes/seed-retail-presets/",
    );
    return res.data.data.attributes;
  },
  async seedClothingSpecs(): Promise<AttributeDefinition[]> {
    const res = await apiClient.post<SuccessEnvelope<{ attributes: AttributeDefinition[] }>>(
      "/attributes/seed-clothing-specs/",
    );
    return res.data.data.attributes;
  },
};

export const attributeOptionsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<AttributeOption>> {
    const res = await apiClient.get<PaginatedResponse<AttributeOption>>("/attribute-options/", { params });
    return res.data;
  },
  async create(payload: {
    attribute_id: string;
    value: string;
    code?: string;
    sort_order?: number;
  }): Promise<AttributeOption> {
    const res = await apiClient.post<SuccessEnvelope<AttributeOption>>("/attribute-options/", payload);
    return res.data.data;
  },
  async update(
    id: string,
    payload: Partial<{ value: string; sort_order: number; is_active: boolean }>,
  ): Promise<AttributeOption> {
    const res = await apiClient.patch<SuccessEnvelope<AttributeOption>>(`/attribute-options/${id}/`, payload);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/attribute-options/${id}/`);
  },
};

export const variantsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<ProductVariant>> {
    const res = await apiClient.get<PaginatedResponse<ProductVariant>>("/variants/", { params });
    return res.data;
  },
  async create(payload: {
    product_id: string;
    sku: string;
    barcode?: string;
    cost_price?: string | null;
    selling_price?: string | null;
    compare_at_price?: string | null;
    attributes?: { attribute_code: string; option_code: string }[];
  }): Promise<ProductVariant> {
    const res = await apiClient.post<SuccessEnvelope<ProductVariant>>("/variants/", payload);
    return res.data.data;
  },
  async update(
    id: string,
    payload: Partial<{
      sku: string;
      barcode: string;
      cost_price: string | null;
      selling_price: string | null;
      compare_at_price: string | null;
    }>,
  ): Promise<ProductVariant> {
    const res = await apiClient.patch<SuccessEnvelope<ProductVariant>>(`/variants/${id}/`, payload);
    return res.data.data;
  },
  async activate(id: string): Promise<ProductVariant> {
    const res = await apiClient.post<SuccessEnvelope<ProductVariant>>(`/variants/${id}/activate/`);
    return res.data.data;
  },
  async deactivate(id: string): Promise<ProductVariant> {
    const res = await apiClient.post<SuccessEnvelope<ProductVariant>>(`/variants/${id}/deactivate/`);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/variants/${id}/?permanent=true`);
  },
  async previewBarcodeLabels(payload: {
    items: { variant_id?: string | null; product_id?: string | null; quantity: number }[];
    template?: "thermal_50x25" | "thermal_38x25" | "a4_24" | "a4_40";
    include_store_name?: boolean;
    include_price?: boolean;
    include_sku?: boolean;
    include_attributes?: boolean;
    auto_assign_missing?: boolean;
  }): Promise<{ template: string; total_labels: number; items: BarcodeLabelPreviewItem[] }> {
    const res = await apiClient.post<
      SuccessEnvelope<{ template: string; total_labels: number; items: BarcodeLabelPreviewItem[] }>
    >("/variants/barcode-labels/", { ...payload, output_format: "json" });
    return res.data.data;
  },
  async downloadBarcodeLabelsPdf(payload: {
    items: { variant_id?: string | null; product_id?: string | null; quantity: number }[];
    template: "thermal_50x25" | "thermal_38x25" | "a4_24" | "a4_40";
    include_store_name: boolean;
    include_price: boolean;
    include_sku: boolean;
    include_attributes: boolean;
    auto_assign_missing?: boolean;
  }): Promise<Blob> {
    const res = await apiClient.post("/variants/barcode-labels/", { ...payload, output_format: "pdf" }, {
      responseType: "blob",
    });
    return res.data as Blob;
  },
};

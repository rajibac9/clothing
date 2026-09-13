import { apiClient } from "@/api/client";
import type { PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type {
  BusinessSettings,
  Currency,
  DocumentPrefix,
  DocumentSettings,
  EcommerceSettings,
  OnboardingStatus,
  POSSettings,
  PurchaseSettings,
  SalesSettings,
  Store,
  StoreCredential,
  TaxSettings,
} from "@/types/settings";

async function getSection<T>(path: string, params?: Record<string, string>): Promise<T> {
  const res = await apiClient.get<SuccessEnvelope<T>>(path, { params });
  return res.data.data;
}
async function patchSection<T>(path: string, body: Partial<T>, params?: Record<string, string>): Promise<T> {
  const res = await apiClient.patch<SuccessEnvelope<T>>(path, body, { params });
  return res.data.data;
}

export const settingsApi = {
  business: {
    get: () => getSection<BusinessSettings>("/settings/business/"),
    update: (body: Partial<BusinessSettings>) => patchSection<BusinessSettings>("/settings/business/", body),
  },
  sales: {
    get: () => getSection<SalesSettings>("/settings/sales/"),
    update: (body: Partial<SalesSettings>) => patchSection<SalesSettings>("/settings/sales/", body),
  },
  purchase: {
    get: () => getSection<PurchaseSettings>("/settings/purchase/"),
    update: (body: Partial<PurchaseSettings>) => patchSection<PurchaseSettings>("/settings/purchase/", body),
  },
  pos: {
    get: (branch?: string) => getSection<POSSettings>("/settings/pos/", branch ? { branch } : undefined),
    update: (body: Partial<POSSettings>, branch?: string) =>
      patchSection<POSSettings>("/settings/pos/", body, branch ? { branch } : undefined),
  },
  tax: {
    get: () => getSection<TaxSettings>("/settings/tax/"),
    update: (body: Partial<TaxSettings>) => patchSection<TaxSettings>("/settings/tax/", body),
  },
  documents: {
    get: (branch?: string) => getSection<DocumentSettings>("/settings/documents/", branch ? { branch } : undefined),
    update: (body: Partial<DocumentSettings>, branch?: string) =>
      patchSection<DocumentSettings>("/settings/documents/", body, branch ? { branch } : undefined),
  },
  ecommerce: {
    get: () => getSection<EcommerceSettings>("/settings/ecommerce/"),
    update: (body: Partial<EcommerceSettings>) => patchSection<EcommerceSettings>("/settings/ecommerce/", body),
  },
  numbering: {
    // A bare, unwrapped array -- NOT SuccessEnvelopeMixin's usual
    // {success, message, data} shape. common/mixins.py only wraps a
    // plain *dict* response; a list (DocumentPrefixView.get's own
    // `Response(DocumentPrefixSerializer(rows, many=True).data)`) passes
    // through untouched, same as a paginated list would.
    get: async (): Promise<DocumentPrefix[]> => {
      const res = await apiClient.get<DocumentPrefix[]>("/settings/numbering/");
      return res.data;
    },
    update: (body: DocumentPrefix) => patchSection<DocumentPrefix>("/settings/numbering/", body),
  },
  currencies: {
    list: async (): Promise<Currency[]> => {
      const res = await apiClient.get<PaginatedResponse<Currency> | SuccessEnvelope<Currency[]>>(
        "/settings/currencies/",
      );
      return Array.isArray(res.data) ? res.data : "results" in res.data ? res.data.results : res.data.data;
    },
  },
  onboarding: {
    get: () => getSection<OnboardingStatus>("/settings/onboarding/"),
  },
  stores: {
    // Bare arrays -- NOT paginated (apps.settings.views.StoreListCreateView.get
    // returns `Response(StoreSerializer(stores, many=True).data)` directly;
    // verified live). A tenant's store count is expected to stay small
    // (spec section 38's "a handful of connected websites"), so this was a
    // deliberate choice on the backend, not an oversight to work around.
    list: async (): Promise<Store[]> => {
      const res = await apiClient.get<Store[]>("/settings/ecommerce/stores/");
      return res.data;
    },
    create: async (body: { name: string; domain: string }): Promise<Store> => {
      const res = await apiClient.post<SuccessEnvelope<Store>>("/settings/ecommerce/stores/", body);
      return res.data.data;
    },
    update: async (id: string, body: Partial<Store>): Promise<Store> => {
      const res = await apiClient.patch<SuccessEnvelope<Store>>(`/settings/ecommerce/stores/${id}/`, body);
      return res.data.data;
    },
    remove: async (id: string): Promise<void> => {
      await apiClient.delete(`/settings/ecommerce/stores/${id}/`);
    },
    listCredentials: async (storeId: string): Promise<StoreCredential[]> => {
      const res = await apiClient.get<StoreCredential[]>(`/settings/ecommerce/stores/${storeId}/credentials/`);
      return res.data;
    },
    createCredential: async (storeId: string): Promise<StoreCredential> => {
      const res = await apiClient.post<SuccessEnvelope<StoreCredential>>(
        `/settings/ecommerce/stores/${storeId}/credentials/`,
        {},
      );
      return res.data.data;
    },
    revokeCredential: async (storeId: string, credentialId: string): Promise<void> => {
      await apiClient.post(`/settings/ecommerce/stores/${storeId}/credentials/${credentialId}/revoke/`);
    },
  },
  preferences: {
    get: () => getSection<{ theme: string; language: string; timezone: string; table_density: string }>(
      "/settings/preferences/",
    ),
    update: (body: Record<string, unknown>) =>
      patchSection<{ theme: string; language: string; timezone: string; table_density: string }>(
        "/settings/preferences/",
        body,
      ),
  },
};

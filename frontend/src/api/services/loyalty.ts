import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type {
  CustomerLoyaltySummary,
  LoyaltyAccount,
  LoyaltyPointTransaction,
  LoyaltyProgram,
  LoyaltyProgramInput,
  LoyaltyTier,
  LoyaltyTierInput,
  ValidateRedemptionResult,
} from "@/types/loyalty";

export const loyaltyProgramsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<LoyaltyProgram>> {
    const res = await apiClient.get<PaginatedResponse<LoyaltyProgram>>("/loyalty/programs/", { params });
    return res.data;
  },
  async create(input: LoyaltyProgramInput & { name: string; code: string; currency: string }): Promise<LoyaltyProgram> {
    const res = await apiClient.post<SuccessEnvelope<LoyaltyProgram>>("/loyalty/programs/", input);
    return res.data.data;
  },
  async update(id: string, input: LoyaltyProgramInput): Promise<LoyaltyProgram> {
    const res = await apiClient.patch<SuccessEnvelope<LoyaltyProgram>>(`/loyalty/programs/${id}/`, input);
    return res.data.data;
  },
  async activate(id: string): Promise<LoyaltyProgram> {
    const res = await apiClient.post<SuccessEnvelope<LoyaltyProgram>>(`/loyalty/programs/${id}/activate/`);
    return res.data.data;
  },
  async deactivate(id: string): Promise<LoyaltyProgram> {
    const res = await apiClient.post<SuccessEnvelope<LoyaltyProgram>>(`/loyalty/programs/${id}/deactivate/`);
    return res.data.data;
  },
};

export const loyaltyTiersApi = {
  async list(params?: ListParams & { program?: string }): Promise<PaginatedResponse<LoyaltyTier>> {
    const res = await apiClient.get<PaginatedResponse<LoyaltyTier>>("/loyalty/tiers/", { params });
    return res.data;
  },
  async create(input: LoyaltyTierInput & { program_id: string; name: string; code: string }): Promise<LoyaltyTier> {
    const res = await apiClient.post<SuccessEnvelope<LoyaltyTier>>("/loyalty/tiers/", input);
    return res.data.data;
  },
  async update(id: string, input: LoyaltyTierInput): Promise<LoyaltyTier> {
    const res = await apiClient.patch<SuccessEnvelope<LoyaltyTier>>(`/loyalty/tiers/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/loyalty/tiers/${id}/`);
  },
};

export const loyaltyAccountsApi = {
  async list(params?: ListParams & { customer?: string; program?: string; status?: string }): Promise<PaginatedResponse<LoyaltyAccount>> {
    const res = await apiClient.get<PaginatedResponse<LoyaltyAccount>>("/loyalty/accounts/", { params });
    return res.data;
  },
  async get(id: string): Promise<LoyaltyAccount> {
    const res = await apiClient.get<SuccessEnvelope<LoyaltyAccount>>(`/loyalty/accounts/${id}/`);
    return res.data.data;
  },
  async suspend(id: string): Promise<LoyaltyAccount> {
    const res = await apiClient.post<SuccessEnvelope<LoyaltyAccount>>(`/loyalty/accounts/${id}/suspend/`);
    return res.data.data;
  },
  async activate(id: string): Promise<LoyaltyAccount> {
    const res = await apiClient.post<SuccessEnvelope<LoyaltyAccount>>(`/loyalty/accounts/${id}/activate/`);
    return res.data.data;
  },
  async close(id: string): Promise<LoyaltyAccount> {
    const res = await apiClient.post<SuccessEnvelope<LoyaltyAccount>>(`/loyalty/accounts/${id}/close/`);
    return res.data.data;
  },
  async adjust(id: string, input: { points: number; reason: string; is_bonus?: boolean }): Promise<LoyaltyAccount> {
    const res = await apiClient.post<SuccessEnvelope<LoyaltyAccount>>(`/loyalty/accounts/${id}/adjust/`, input);
    return res.data.data;
  },
  async redeem(id: string, input: { points: number; sales_order_id?: string }): Promise<LoyaltyAccount> {
    const res = await apiClient.post<SuccessEnvelope<LoyaltyAccount>>(`/loyalty/accounts/${id}/redeem/`, input);
    return res.data.data;
  },
  async transactions(id: string, params?: ListParams): Promise<PaginatedResponse<LoyaltyPointTransaction>> {
    const res = await apiClient.get<PaginatedResponse<LoyaltyPointTransaction>>(`/loyalty/accounts/${id}/transactions/`, { params });
    return res.data;
  },
};

export const loyaltyApi = {
  async validateRedemption(input: { account_id: string; points: number; sales_order_id?: string }): Promise<ValidateRedemptionResult> {
    const res = await apiClient.post<SuccessEnvelope<ValidateRedemptionResult>>("/loyalty/validate-redemption/", input);
    return res.data.data;
  },
  async customerSummary(customerId: string): Promise<CustomerLoyaltySummary> {
    const res = await apiClient.get<SuccessEnvelope<CustomerLoyaltySummary>>(`/customers/${customerId}/loyalty/`);
    return res.data.data;
  },
  async enrollCustomer(customerId: string, programId?: string): Promise<LoyaltyAccount> {
    const res = await apiClient.post<SuccessEnvelope<LoyaltyAccount>>(`/customers/${customerId}/loyalty/enroll/`, programId ? { program_id: programId } : {});
    return res.data.data;
  },
};

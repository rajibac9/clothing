import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type {
  Account,
  AccountInput,
  BalanceSheetReport,
  FiscalYear,
  FiscalYearInput,
  GeneralLedgerReport,
  JournalEntry,
  JournalEntryCreateInput,
  JournalEntryLineInput,
  ProfitAndLossReport,
  TrialBalanceReport,
} from "@/types/accounting";

export const accountsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Account>> {
    const res = await apiClient.get<PaginatedResponse<Account>>("/accounting/accounts/", { params });
    return res.data;
  },
  async create(input: AccountInput & { code: string; name: string; account_type: string }): Promise<Account> {
    const res = await apiClient.post<SuccessEnvelope<Account>>("/accounting/accounts/", input);
    return res.data.data;
  },
  async update(id: string, input: AccountInput): Promise<Account> {
    const res = await apiClient.patch<SuccessEnvelope<Account>>(`/accounting/accounts/${id}/`, input);
    return res.data.data;
  },
};

export const journalEntriesApi = {
  async list(params?: ListParams & { status?: string }): Promise<PaginatedResponse<JournalEntry>> {
    const res = await apiClient.get<PaginatedResponse<JournalEntry>>("/accounting/journals/", { params });
    return res.data;
  },
  async get(id: string): Promise<JournalEntry> {
    const res = await apiClient.get<SuccessEnvelope<JournalEntry>>(`/accounting/journals/${id}/`);
    return res.data.data;
  },
  async create(input: JournalEntryCreateInput): Promise<JournalEntry> {
    const res = await apiClient.post<SuccessEnvelope<JournalEntry>>("/accounting/journals/", input);
    return res.data.data;
  },
  async post(id: string): Promise<JournalEntry> {
    const res = await apiClient.post<SuccessEnvelope<JournalEntry>>(`/accounting/journals/${id}/post/`);
    return res.data.data;
  },
  async reverse(id: string, input?: { entry_date?: string; description?: string }): Promise<JournalEntry> {
    const res = await apiClient.post<SuccessEnvelope<JournalEntry>>(`/accounting/journals/${id}/reverse/`, input ?? {});
    return res.data.data;
  },
  async addLine(id: string, input: JournalEntryLineInput): Promise<JournalEntry> {
    const res = await apiClient.post<SuccessEnvelope<JournalEntry>>(`/accounting/journals/${id}/lines/`, input);
    return res.data.data;
  },
  async removeLine(id: string, lineId: number): Promise<void> {
    await apiClient.delete(`/accounting/journals/${id}/lines/${lineId}/`);
  },
};

export const fiscalYearsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<FiscalYear>> {
    const res = await apiClient.get<PaginatedResponse<FiscalYear>>("/accounting/fiscal-years/", { params });
    return res.data;
  },
  async create(input: FiscalYearInput): Promise<FiscalYear> {
    const res = await apiClient.post<SuccessEnvelope<FiscalYear>>("/accounting/fiscal-years/", input);
    return res.data.data;
  },
  async update(id: string, input: Partial<FiscalYearInput>): Promise<FiscalYear> {
    const res = await apiClient.patch<SuccessEnvelope<FiscalYear>>(`/accounting/fiscal-years/${id}/`, input);
    return res.data.data;
  },
  async close(id: string): Promise<FiscalYear> {
    const res = await apiClient.post<SuccessEnvelope<FiscalYear>>(`/accounting/fiscal-years/${id}/close/`);
    return res.data.data;
  },
};

export const accountingReportsApi = {
  async generalLedger(params: { account: string; date_from?: string; date_to?: string }): Promise<GeneralLedgerReport> {
    const res = await apiClient.get<SuccessEnvelope<GeneralLedgerReport>>("/accounting/reports/general-ledger/", { params });
    return res.data.data;
  },
  async trialBalance(params?: { as_of_date?: string }): Promise<TrialBalanceReport> {
    const res = await apiClient.get<SuccessEnvelope<TrialBalanceReport>>("/accounting/reports/trial-balance/", { params });
    return res.data.data;
  },
  async profitAndLoss(params: { date_from: string; date_to: string }): Promise<ProfitAndLossReport> {
    const res = await apiClient.get<SuccessEnvelope<ProfitAndLossReport>>("/accounting/reports/profit-loss/", { params });
    return res.data.data;
  },
  async balanceSheet(params?: { as_of_date?: string }): Promise<BalanceSheetReport> {
    const res = await apiClient.get<SuccessEnvelope<BalanceSheetReport>>("/accounting/reports/balance-sheet/", { params });
    return res.data.data;
  },
};

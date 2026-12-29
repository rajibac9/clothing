import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type {
  Expense,
  ExpenseAttachment,
  ExpenseAttachmentInput,
  ExpenseCategory,
  ExpenseCategoryInput,
  ExpenseInput,
  ExpensePayee,
  ExpensePayeeInput,
  RecurringExpenseTemplate,
  RecurringExpenseTemplateInput,
} from "@/types/expenses";

export const expensesApi = {
  async list(params?: ListParams & { status?: string }): Promise<PaginatedResponse<Expense>> {
    const res = await apiClient.get<PaginatedResponse<Expense>>("/expenses/", { params });
    return res.data;
  },
  async get(id: string): Promise<Expense> {
    const res = await apiClient.get<SuccessEnvelope<Expense>>(`/expenses/${id}/`);
    return res.data.data;
  },
  async create(input: ExpenseInput & { category_id: string; expense_date: string; currency: string; subtotal: string }): Promise<Expense> {
    const res = await apiClient.post<SuccessEnvelope<Expense>>("/expenses/", input);
    return res.data.data;
  },
  async update(id: string, input: ExpenseInput): Promise<Expense> {
    const res = await apiClient.patch<SuccessEnvelope<Expense>>(`/expenses/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/expenses/${id}/`);
  },
  async submit(id: string): Promise<Expense> {
    const res = await apiClient.post<SuccessEnvelope<Expense>>(`/expenses/${id}/submit/`);
    return res.data.data;
  },
  async approve(id: string): Promise<Expense> {
    const res = await apiClient.post<SuccessEnvelope<Expense>>(`/expenses/${id}/approve/`);
    return res.data.data;
  },
  async reject(id: string, rejection_reason: string): Promise<Expense> {
    const res = await apiClient.post<SuccessEnvelope<Expense>>(`/expenses/${id}/reject/`, { rejection_reason });
    return res.data.data;
  },
  async pay(id: string, input: { payment_method_id?: string; payment_reference?: string }): Promise<Expense> {
    const res = await apiClient.post<SuccessEnvelope<Expense>>(`/expenses/${id}/pay/`, input);
    return res.data.data;
  },
  async cancel(id: string): Promise<Expense> {
    const res = await apiClient.post<SuccessEnvelope<Expense>>(`/expenses/${id}/cancel/`);
    return res.data.data;
  },
  async addAttachment(id: string, input: ExpenseAttachmentInput): Promise<ExpenseAttachment> {
    const res = await apiClient.post<SuccessEnvelope<ExpenseAttachment>>(`/expenses/${id}/attachments/`, input);
    return res.data.data;
  },
};

export const expenseCategoriesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<ExpenseCategory>> {
    const res = await apiClient.get<PaginatedResponse<ExpenseCategory>>("/expense-categories/", { params });
    return res.data;
  },
  async create(input: ExpenseCategoryInput & { name: string; code: string }): Promise<ExpenseCategory> {
    const res = await apiClient.post<SuccessEnvelope<ExpenseCategory>>("/expense-categories/", input);
    return res.data.data;
  },
  async update(id: string, input: ExpenseCategoryInput): Promise<ExpenseCategory> {
    const res = await apiClient.patch<SuccessEnvelope<ExpenseCategory>>(`/expense-categories/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/expense-categories/${id}/`);
  },
};

export const expensePayeesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<ExpensePayee>> {
    const res = await apiClient.get<PaginatedResponse<ExpensePayee>>("/expense-payees/", { params });
    return res.data;
  },
  async create(input: ExpensePayeeInput & { name: string }): Promise<ExpensePayee> {
    const res = await apiClient.post<SuccessEnvelope<ExpensePayee>>("/expense-payees/", input);
    return res.data.data;
  },
  async update(id: string, input: ExpensePayeeInput): Promise<ExpensePayee> {
    const res = await apiClient.patch<SuccessEnvelope<ExpensePayee>>(`/expense-payees/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/expense-payees/${id}/`);
  },
};

export const recurringExpensesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<RecurringExpenseTemplate>> {
    const res = await apiClient.get<PaginatedResponse<RecurringExpenseTemplate>>("/recurring-expenses/", { params });
    return res.data;
  },
  async create(input: RecurringExpenseTemplateInput & { category_id: string; currency: string; subtotal: string; frequency: string; start_date: string }): Promise<RecurringExpenseTemplate> {
    const res = await apiClient.post<SuccessEnvelope<RecurringExpenseTemplate>>("/recurring-expenses/", input);
    return res.data.data;
  },
  async update(id: string, input: RecurringExpenseTemplateInput): Promise<RecurringExpenseTemplate> {
    const res = await apiClient.patch<SuccessEnvelope<RecurringExpenseTemplate>>(`/recurring-expenses/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/recurring-expenses/${id}/`);
  },
  async generate(id: string): Promise<Expense> {
    const res = await apiClient.post<SuccessEnvelope<Expense>>(`/recurring-expenses/${id}/generate/`);
    return res.data.data;
  },
};

import { apiClient } from "@/api/client";
import type { SuccessEnvelope } from "@/types/api";
import type { BusinessDashboard, RecentActivityFeed } from "@/types/reports";
import type { SalesSummary } from "@/types/reports-sales";

export type Row = Record<string, string | number | boolean | null | undefined>;
type ReportParams = Record<string, string | number | boolean | undefined>;

/** A dict-shaped report -- common.mixins.SuccessEnvelopeMixin wraps any
 * PLAIN DICT response (never a list), so this unwraps `{success,
 * message, data}`. */
async function getDict<T>(path: string, params?: ReportParams): Promise<T> {
  const res = await apiClient.get<SuccessEnvelope<T>>(path, { params });
  return res.data.data;
}

/** A list-shaped report -- SuccessEnvelopeMixin does NOT wrap a bare
 * list response (its own "is_plain_object" check requires a dict), so
 * these come back as a raw JSON array with no envelope at all. Getting
 * this distinction wrong per-endpoint is exactly the Development Rule
 * 80 class of bug -- each function below was checked against its own
 * selector's actual `return {...}` vs `return [...]` in apps.reports. */
async function getList<T>(path: string, params?: ReportParams): Promise<T[]> {
  const res = await apiClient.get<T[]>(path, { params });
  return res.data;
}

export const reportsApi = {
  async dashboard(): Promise<BusinessDashboard> {
    return getDict("/reports/dashboard/");
  },
  /** A dict of five separately-shaped lists (see RecentActivityFeed's
   * own docstring) -- NOT a single unified array. Fixed here after
   * finding the Phase 26 dashboard widget assumed a flat array and
   * would throw ("activity.map is not a function") the moment this
   * endpoint returned real data; see flattenRecentActivity(). */
  async recentActivity(): Promise<RecentActivityFeed> {
    return getDict("/reports/dashboard/recent-activity/");
  },
  async salesSummary(): Promise<SalesSummary> {
    return getDict("/reports/sales/");
  },
};

export const salesReportsApi = {
  summary: (params: ReportParams) => getDict<Row>("/reports/sales/", params),
  trend: (params: ReportParams) => getList<Row>("/reports/sales/trend/", params),
  byBranch: (params: ReportParams) => getList<Row>("/reports/sales/branches/", params),
  byWarehouse: (params: ReportParams) => getList<Row>("/reports/sales/warehouses/", params),
  /** {pos: {sales, orders}, sales: {sales, orders}} -- a fixed two-key
   * dict, not a row list (apps.reports.selectors.sales.sales_by_channel). */
  byChannel: (params: ReportParams) => getDict<{ pos: Row; sales: Row }>("/reports/sales/channels/", params),
  byPaymentMethod: (params: ReportParams) => getList<Row>("/reports/sales/payment-methods/", params),
  byCashier: (params: ReportParams) => getList<Row>("/reports/sales/cashiers/", params),
  products: (params: ReportParams) => getList<Row>("/reports/sales/products/", params),
  topProducts: (params: ReportParams) => getList<Row>("/reports/sales/products/top/", params),
  worstProducts: (params: ReportParams) => getList<Row>("/reports/sales/products/worst/", params),
  byCategory: (params: ReportParams) => getList<Row>("/reports/sales/categories/", params),
  byBrand: (params: ReportParams) => getList<Row>("/reports/sales/brands/", params),
  byVariant: (params: ReportParams) => getList<Row>("/reports/sales/variants/", params),
  bySize: (params: ReportParams) => getList<Row>("/reports/sales/by-size/", params),
  byColor: (params: ReportParams) => getList<Row>("/reports/sales/by-color/", params),
};

export const inventoryReportsApi = {
  dashboard: (params?: ReportParams) => getDict<Row>("/reports/inventory/", params),
  variants: (params?: ReportParams) => getList<Row>("/reports/inventory/variants/", params),
  slowMoving: (params?: ReportParams) => getList<Row>("/reports/inventory/slow-moving/", params),
  lowStock: (params?: ReportParams) => getList<Row>("/reports/inventory/low-stock/", params),
  outOfStock: (params?: ReportParams) => getList<Row>("/reports/inventory/out-of-stock/", params),
  movements: (params?: ReportParams) => getList<Row>("/reports/inventory/movements/", params),
  /** `{ "0-30": [...], "31-60": [...], ... }` -- age buckets, not a flat
   * row list (apps.reports.selectors.inventory.inventory_aging_report). */
  aging: (params?: ReportParams) => getDict<Record<string, Row[]>>("/reports/inventory/aging/", params),
  turnover: (params?: ReportParams) => getDict<Row>("/reports/inventory/turnover/", params),
};

export async function downloadReportExport(
  path: string,
  params: ReportParams | undefined,
  format: "csv" | "pdf",
  filename: string,
): Promise<void> {
  const res = await apiClient.get(path, {
    params: { ...(params ?? {}), export: format },
    responseType: "blob",
  });
  const blob = new Blob([res.data as BlobPart], {
    type: format === "pdf" ? "application/pdf" : "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.${format}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const purchaseReportsApi = {
  summary: (params: ReportParams) => getDict<Row>("/reports/purchases/", params),
  trend: (params: ReportParams) => getList<Row>("/reports/purchases/trend/", params),
  supplierReport: (params: ReportParams) => getList<Row>("/reports/suppliers/", params),
  supplierPerformance: (params: ReportParams) => getDict<Row>("/reports/suppliers/performance/", params),
};

export const customerReportsApi = {
  dashboard: (params: ReportParams) => getDict<Row>("/reports/customers/", params),
  salesReport: (params: ReportParams) => getList<Row>("/reports/customers/sales/", params),
  topCustomers: (params: ReportParams) => getList<Row>("/reports/customers/top/", params),
  segments: (params: ReportParams) => getDict<Row>("/reports/customers/segments/", params),
};

export const expenseReportsApi = {
  summary: (params: ReportParams) => getDict<Row>("/reports/expenses/", params),
  byCategory: (params: ReportParams) => getList<Row>("/reports/expenses/by-category/", params),
  trend: (params: ReportParams) => getList<Row>("/reports/expenses/trend/", params),
};

export const financialReportsApi = {
  profitAndLoss: (params: ReportParams) => getDict<Row>("/reports/financial/profit-loss/", params),
  balanceSheet: (params: ReportParams) => getDict<Row>("/reports/financial/balance-sheet/", params),
  /** Always {"available": false, "reason": "..."} today -- Phase 17's
   * accounting module has no cash-flow report to wrap (see the
   * selector's own docstring: never invent a simplified calculation the
   * official accounting source doesn't itself support). */
  cashFlow: () => getDict<{ available: boolean; reason?: string }>("/reports/financial/cash-flow/"),
  receivables: () => getDict<{ available: boolean; reason?: string; rows: Row[] }>("/reports/financial/receivables/"),
  payables: () => getDict<{ available: boolean; reason?: string; rows: Row[] }>("/reports/financial/payables/"),
  tax: (params: ReportParams) => getDict<Row>("/reports/financial/tax/", params),
};

/** The remaining categories (Returns, Payments, Employees, Promotions,
 * Loyalty, Branches) each expose their own real endpoint but share
 * these generic accessors rather than a bespoke typed function per
 * field -- every value still comes straight from that category's own
 * selector, rendered through ReportStatGrid/ReportTable's generic
 * renderers. Dict-vs-list per endpoint verified the same way as above. */
export const genericReportsApi = {
  returnsSummary: (params: ReportParams) => getDict<Row>("/reports/returns/", params),
  returnReasons: (params: ReportParams) => getList<Row>("/reports/returns/reasons/", params),
  payments: (params: ReportParams) => getList<Row>("/reports/payments/", params),
  paymentReconciliation: (params: ReportParams) => getDict<Row>("/reports/payments/reconciliation/", params),
  employeeSales: (params: ReportParams) => getList<Row>("/reports/employees/", params),
  promotions: (params: ReportParams) => getList<Row>("/reports/promotions/", params),
  coupons: (params: ReportParams) => getList<Row>("/reports/promotions/coupons/", params),
  loyalty: (params: ReportParams) => getDict<Row>("/reports/loyalty/", params),
  loyaltyTiers: (params: ReportParams) => getList<Row>("/reports/loyalty/tiers/", params),
  branchPerformance: (params: ReportParams) => getList<Row>("/reports/branches/", params),
};

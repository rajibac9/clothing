export interface DashboardInsight {
  type: string;
  message: string;
}

export interface DashboardTopRow {
  product_id?: string | number;
  product_name?: string;
  category_name?: string;
  brand_name?: string;
  units_sold?: string;
  net_sales?: string;
}

export interface BusinessDashboard {
  period: { from: string; to: string };
  today: { sales: string; orders: number; returns: string; expenses: string; profit?: string };
  monthly: { sales: string; expenses: string; /** Null when nothing was sold last month. */ growth_percent: string | null; profit?: string; margin_percent?: string };
  customers: { total: number; new: number };
  inventory: { inventory_value: string; low_stock: number; out_of_stock: number };
  top_products: DashboardTopRow[];
  top_categories: DashboardTopRow[];
  top_brands: DashboardTopRow[];
  best_branch: { branch_name?: string; sales: string } | null;
  insights: DashboardInsight[];
  /** Only present when the caller also holds `reports.advanced.view`
   * (apps.reports.views.dashboard.DashboardView). */
  receivables_payables?: {
    outstanding_receivables: string | null;
    outstanding_payables: string | null;
  };
}

/**
 * The REAL shape of GET /reports/dashboard/recent-activity/
 * (apps.reports.selectors.dashboard.recent_activity) -- five separately
 * shaped lists, each row carrying that source model's own field names
 * (a sale has order_number/total_amount, a return has return_number/
 * total_refund_amount, ...), never one unified item shape. Normalized
 * into RecentActivityItem[] for display by flattenRecentActivity()
 * below -- a presentation-only relabeling, not a recalculation of any
 * figure (every amount is used exactly as the backend returned it).
 */
export interface RecentActivityFeed {
  recent_sales: { public_id: string; order_number: string; total_amount: string; created_at: string }[];
  recent_returns: { public_id: string; return_number: string; total_refund_amount: string; completed_at: string }[];
  recent_purchases: { public_id: string; po_number: string; total_amount: string; created_at: string }[];
  recent_payments: { public_id: string; transaction_number: string; amount: string; initiated_at: string }[];
  recent_expenses: { public_id: string; expense_number: string; total_amount: string; paid_at: string }[];
}

export interface RecentActivityItem {
  type: "sale" | "return" | "purchase" | "payment" | "expense";
  description: string;
  amount?: string;
  occurred_at: string;
  /** Its own page, when it has one. */
  to?: string;
}

export function flattenRecentActivity(feed: RecentActivityFeed, limit = 10): RecentActivityItem[] {
  const items: RecentActivityItem[] = [
    ...feed.recent_sales.map((r) => ({ type: "sale" as const, description: `Sale ${r.order_number}`, amount: r.total_amount, occurred_at: r.created_at, to: `/app/sales/${r.public_id}` })),
    ...feed.recent_returns.map((r) => ({ type: "return" as const, description: `Return ${r.return_number}`, amount: r.total_refund_amount, occurred_at: r.completed_at, to: `/app/sales/returns/${r.public_id}` })),
    ...feed.recent_purchases.map((r) => ({ type: "purchase" as const, description: `Purchase order ${r.po_number}`, amount: r.total_amount, occurred_at: r.created_at, to: `/app/purchases/${r.public_id}` })),
    ...feed.recent_payments.map((r) => ({ type: "payment" as const, description: `Payment ${r.transaction_number}`, amount: r.amount, occurred_at: r.initiated_at })),
    ...feed.recent_expenses.map((r) => ({ type: "expense" as const, description: `Expense ${r.expense_number}`, amount: r.total_amount, occurred_at: r.paid_at, to: `/app/expenses/${r.public_id}` })),
  ];
  return items
    .filter((i) => i.occurred_at)
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())
    .slice(0, limit);
}

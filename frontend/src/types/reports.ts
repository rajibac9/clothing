export interface DashboardInsight {
  type: string;
  message: string;
}

export interface DashboardTopRow {
  product_name?: string;
  category_name?: string;
  brand_name?: string;
  quantity_sold?: string;
  revenue?: string;
}

export interface BusinessDashboard {
  period: { from: string; to: string };
  today: { sales: string; orders: number; returns: string; expenses: string; profit?: string };
  monthly: { sales: string; expenses: string; growth_percent: string; profit?: string; margin_percent?: string };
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

export interface RecentActivityItem {
  type: string;
  description: string;
  amount?: string;
  occurred_at: string;
}

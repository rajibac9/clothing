export interface SalesSummary {
  period: { from: string; to: string };
  gross_sales: string;
  discounts: string;
  returns: string;
  net_sales: string;
  tax: string;
  final_sales?: string;
  gross_profit?: string;
  order_count?: number;
  units_sold?: string;
}

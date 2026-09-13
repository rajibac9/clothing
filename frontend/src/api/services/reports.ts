import { apiClient } from "@/api/client";
import type { SuccessEnvelope } from "@/types/api";
import type { BusinessDashboard, RecentActivityItem } from "@/types/reports";
import type { SalesSummary } from "@/types/reports-sales";

export const reportsApi = {
  async dashboard(): Promise<BusinessDashboard> {
    const res = await apiClient.get<SuccessEnvelope<BusinessDashboard>>("/reports/dashboard/");
    return res.data.data;
  },
  async recentActivity(): Promise<RecentActivityItem[]> {
    const res = await apiClient.get<SuccessEnvelope<RecentActivityItem[]>>("/reports/dashboard/recent-activity/");
    return res.data.data;
  },
  async salesSummary(): Promise<SalesSummary> {
    const res = await apiClient.get<SuccessEnvelope<SalesSummary>>("/reports/sales/");
    return res.data.data;
  },
};

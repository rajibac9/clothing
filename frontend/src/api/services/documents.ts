import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse } from "@/types/api";
import type { Document } from "@/types/documents";

export const documentsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Document>> {
    const res = await apiClient.get<PaginatedResponse<Document>>("/documents/", { params });
    return res.data;
  },
  /**
   * The download endpoint requires the same Bearer token as every other
   * request (see apps.documents.views.DocumentViewSet.finalize_response's
   * own override for `download`, Phase 23) -- a plain `<a href>` to it
   * would 401, since only this app's axios instance attaches that
   * header. Fetching as a blob through the authenticated client and
   * opening THAT object URL is what actually works.
   */
  async openDocument(id: string): Promise<void> {
    const res = await apiClient.get(`/documents/${id}/download/`, { responseType: "blob" });
    const blobUrl = URL.createObjectURL(res.data as Blob);
    window.open(blobUrl, "_blank", "noopener,noreferrer");
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  },
};

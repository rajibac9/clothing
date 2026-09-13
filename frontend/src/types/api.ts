/**
 * Shape of every response produced by the backend's own conventions
 * (common.mixins.SuccessEnvelopeMixin / common.exceptions.handlers).
 * See docs/frontend/API_INTEGRATION.md.
 */
export interface SuccessEnvelope<T> {
  success: true;
  message: string;
  data: T;
}

export interface ErrorEnvelope {
  success: false;
  message: string;
  errors?: Record<string, string[]> | string[] | null;
}

/** DRF's own (never double-wrapped) pagination shape. */
export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface ListParams {
  page?: number;
  page_size?: number;
  search?: string;
  ordering?: string;
  [key: string]: string | number | boolean | undefined;
}

import { ApiError } from "@/api/client";

/**
 * Central mapping from an HTTP status to the professional, non-technical
 * message spec section 48 asks for. `err.message` (from the backend's
 * own envelope) is used first when present -- these are only the
 * fallback for a status DRF didn't already attach a clear message to.
 */
const STATUS_FALLBACKS: Record<number, string> = {
  400: "That request wasn't valid. Please check the form and try again.",
  401: "Your session has expired. Please log in again.",
  403: "You do not have permission to do that.",
  404: "We couldn't find that record.",
  409: "This conflicts with existing data. Please refresh and try again.",
  422: "Please fix the highlighted fields and try again.",
  429: "You're doing that too often. Please wait a moment and try again.",
  500: "Something went wrong on our end. Please try again shortly.",
}

export function friendlyErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message || STATUS_FALLBACKS[error.status] || "Something went wrong. Please try again.";
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

/** Flattens the backend's `errors` map ({field: [msg, ...]}) into
 * `{field: "msg"}` for react-hook-form's `setError`. */
export function fieldErrorsFrom(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !error.errors || Array.isArray(error.errors)) return {};
  const out: Record<string, string> = {};
  for (const [field, messages] of Object.entries(error.errors)) {
    if (Array.isArray(messages) && messages.length > 0) out[field] = messages[0];
  }
  return out;
}

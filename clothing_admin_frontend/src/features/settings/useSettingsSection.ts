import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { useToast } from "@/components/ui/ToastProvider";
import { friendlyErrorMessage } from "@/utils/apiError";

/**
 * Shared GET-then-local-edit-then-PATCH lifecycle for a settings section
 * (Phase 24 spec section 59's own one-section-per-endpoint design). Every
 * settings panel is this hook plus its own field layout -- never its own
 * hand-rolled fetch/save wiring.
 */
export function useSettingsSection<T extends object>(
  queryKey: unknown[],
  getFn: () => Promise<T>,
  updateFn: (patch: Partial<T>) => Promise<T>,
) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [draft, setDraft] = useState<T | null>(null);

  const query = useQuery({ queryKey, queryFn: getFn });

  useEffect(() => {
    if (query.data && !draft) setDraft(query.data);
  }, [query.data, draft]);

  const mutation = useMutation({
    mutationFn: (patch: Partial<T>) => updateFn(patch),
    onSuccess: (saved) => {
      setDraft(saved);
      void queryClient.invalidateQueries({ queryKey });
      push({ variant: "success", title: "Saved" });
    },
    onError: (err) => push({ variant: "error", title: "Not saved", description: friendlyErrorMessage(err) }),
  });

  const set = <K extends keyof T>(key: K, value: T[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const isDirty = draft && query.data ? JSON.stringify(draft) !== JSON.stringify(query.data) : false;

  return {
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    original: query.data,
    draft,
    set,
    isDirty,
    save: (patch?: Partial<T>) => mutation.mutate(patch ?? (draft as Partial<T>)),
    isSaving: mutation.isPending,
    /** Back to what the server has. */
    undo: () => setDraft(query.data ?? null),
  };
}

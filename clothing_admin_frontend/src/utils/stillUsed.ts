/** Removing an address, a department, a payee and so on only marks it: old
 * records still name it. Lists and dropdowns leave it out, except the one a
 * record being edited already has (`keep`), or saving would clear it. */
export function stillUsed<T extends { id: string | number; is_active?: boolean }>(rows: T[] | undefined, keep?: string | number | null): T[] {
  return (rows ?? []).filter((row) => row.is_active !== false || row.id === keep);
}

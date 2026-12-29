/** Departments, positions and ways to pay each need a code nobody reads: it is
 * made from the name. A name without Latin letters gets a short random one. */
export function shortCode(name: string): string {
  const letters = name.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 20);
  return letters || `C-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

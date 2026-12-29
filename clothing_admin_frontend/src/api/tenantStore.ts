/**
 * The shop that is open, kept outside React so that the axios interceptor in
 * client.ts can name it in every request. TenantProvider is what changes it.
 * It grants nothing: the backend checks membership again on every request.
 */
let currentTenantId: string | null = null;

export function getCurrentTenantId(): string | null {
  return currentTenantId;
}

export function setCurrentTenantId(id: string | null): void {
  currentTenantId = id;
}

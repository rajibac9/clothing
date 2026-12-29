/** One question to this store's own /api/checkout/*. */

/** @typedef {{ error: string, message?: string, fields?: Record<string, string> }} Refusal */

export const TIMEOUT_MS = 20_000;

/**
 * @param {string} path @param {unknown} body
 * @returns {Promise<any>}
 * @throws {Refusal}
 */
export async function post(path, body) {
  /** @type {Response} */
  let res;
  try {
    res = await fetch(`/api/checkout/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw { error: "offline" };
  }
  const json = await res.json().catch(() => ({ error: "unavailable" }));
  if (!res.ok) throw json;
  return json;
}

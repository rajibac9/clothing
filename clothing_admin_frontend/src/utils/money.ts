/** Rupees typed or sent as text, as whole paisa, so sums on screen are exact. Null when it is not an amount. */
export function paisa(text: string): number | null {
  const m = /^(\d{1,10})(?:\.(\d{1,4}))?$/.exec(text.replaceAll(",", "").trim());
  if (!m) return null;
  const part = (m[2] ?? "").padEnd(4, "0");
  return part.endsWith("00") ? Number(m[1]) * 100 + Number(part.slice(0, 2)) : null;
}

export function rupees(amount: number): string {
  const whole = Math.trunc(Math.abs(amount) / 100);
  return `${amount < 0 ? "-" : ""}${whole}.${String(Math.abs(amount) % 100).padStart(2, "0")}`;
}

/** Today in Nepal's own days, wherever the computer thinks it is. */
export const today = () => new Date(Date.now() + 345 * 60_000).toISOString().slice(0, 10);

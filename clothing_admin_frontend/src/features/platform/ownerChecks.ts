/** Small slips that send an owner's first email to nobody. */

const MAILBOXES = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "live.com"];
/** Real ones that only look like a slip. */
const REAL = ["ymail.com", "mail.com", "email.com", "aol.com"];

export const looksLikeEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email.trim());

/** Letters to add, drop, change or swap to turn one word into the other. */
function slips(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  return rows[a.length][b.length];
}

/** "rita@gmial.com" → "rita@gmail.com". Null when the address looks meant. */
export function meantEmail(email: string): string | null {
  const [name, domain] = email.trim().toLowerCase().split("@");
  if (!name || !domain || domain.length < 5 || MAILBOXES.includes(domain) || REAL.includes(domain)) return null;
  const close = MAILBOXES.find((m) => slips(domain, m) <= (m.length > 8 ? 2 : 1));
  return close ? `${name}@${close}` : null;
}

/** Only a remark: numbers from abroad are fine too. */
export function phoneRemark(phone: string): string | undefined {
  const digits = phone.replace(/\D/g, "").replace(/^977(?=9)/, "");
  if (!digits.startsWith("9") || digits.length < 6 || digits.length === 10) return undefined;
  return `A mobile number in Nepal has 10 digits. This one has ${digits.length}.`;
}

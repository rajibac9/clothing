/**
 * A price: "NPR 4,850 INCL. VAT", optional struck compare-at, optional note (COD).
 * A shop that is not registered for VAT shows the bare price: its price holds no
 * VAT to include (Q13). Server component. Amounts are decimal strings, formatted only.
 */

import { formatNPR } from "@/lib/npr.js";
import styles from "./Price.module.css";

/**
 * What the price already holds, or nothing to say.
 * @param {boolean | undefined} vat world.commerce.vat
 * @returns {string | null}
 */
export const taxLabel = (vat) => (vat === false ? null : "INCL. VAT");

/**
 * @param {{ amount: string, compareAt?: string | null, note?: string | null, vat?: boolean, size?: "row" | "lede" }} props
 */
export function Price({ amount, compareAt = null, note = null, vat = true, size = "row" }) {
  const tax = taxLabel(vat);
  return (
    <span className={`${styles.price} ${styles[size]}`}>
      <span className={styles.amount}>{formatNPR(amount)}</span>
      {compareAt ? (
        <s className={styles.was}>
          <span className="visually-hidden">was </span>
          {formatNPR(compareAt)}
        </s>
      ) : null}
      {tax || note ? (
        <span className="mono">
          {tax}
          {note ? <span data-price-note>{tax ? ` · ${note}` : note}</span> : null}
        </span>
      ) : null}
    </span>
  );
}

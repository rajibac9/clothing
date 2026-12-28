/**
 * The `index` recipe: a numbered list, mono index + name + price. Used at the
 * end of a walk (home, collection) so every piece is one tap away.
 */

import Link from "next/link";
import { formatNPR } from "@/lib/npr.js";
import styles from "./IndexList.module.css";

/**
 * @param {{ pieces: Pick<import("@/lib/contracts.js").PieceSummary, "slug" | "name" | "price">[], start?: number }} props
 */
export function IndexList({ pieces, start = 1 }) {
  const width = String(pieces.length + start - 1).length < 2 ? 2 : String(pieces.length + start - 1).length;
  return (
    <ol className={styles.index}>
      {pieces.map((p, i) => (
        <li key={p.slug}>
          <Link href={`/piece/${p.slug}`} className={styles.row}>
            <span className="mono">{String(i + start).padStart(width, "0")}</span>
            <span className={styles.name}>{p.name}</span>
            <span className={styles.price}>{formatNPR(p.price)}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

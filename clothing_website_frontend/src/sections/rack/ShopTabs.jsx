/** The kinds of clothes as a row of words, on top of the shop's own pages (ADR 0043). */

import Link from "next/link";
import { HereInView } from "@/ui/HereInView.jsx";
import { kindHref } from "./departments.js";
import styles from "./ShopTabs.module.css";

/** @param {{ kinds: import("@/lib/rack-data.js").Kind[], now?: string }} props now = the id of the kind you are at; none = everything */
export function ShopTabs({ kinds, now }) {
  return (
    <nav className={styles.tabs} aria-label="Kinds of clothes">
      <ul>
        <li>
          <Link href="/shop" aria-current={now ? undefined : "page"} prefetch={false}>
            Everything
          </Link>
        </li>
        {kinds.map((k) => (
          <li key={k.id}>
            <Link href={kindHref(k)} aria-current={k.id === now ? "page" : undefined} prefetch={false}>
              {k.name} <span className={styles.count}>{k.pieces.length}</span>
            </Link>
          </li>
        ))}
      </ul>
      <HereInView />
    </nav>
  );
}

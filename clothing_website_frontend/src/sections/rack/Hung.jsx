/**
 * Clothes to choose from, hung in rows on the shop's own steel bars (ADR 0043): every
 * piece of a kind at once, with its colour, sizes and price. What can't hang stands on a
 * shelf, somebody wearing a piece stands under the bar, and a piece whose photo is still
 * to come is an empty hanger. Server only; plain links.
 */

import Link from "next/link";
import { Price } from "@/ui/Price.jsx";
import { imgSources } from "@/ui/img.js";
import { Hanger } from "./Hanger.jsx";
import styles from "./Hung.module.css";

/** @typedef {import("@/lib/contracts.js").PieceDTO} PieceDTO */

const SIZES = "(max-width: 39.99rem) 46vw, (max-width: 63.99rem) 30vw, 22vw";

/** @param {PieceDTO} p */
const wayOf = (p) => (p.cutout ? "hangs" : p.worn ? "worn" : p.images.length ? "print" : "none");

/** @param {{ piece: PieceDTO, eager: boolean }} props */
function Photo({ piece, eager }) {
  const way = wayOf(piece);
  if (way === "none")
    return (
      <span className={styles.empty}>
        <Hanger className={styles.hanger} />
        <span>Photo coming</span>
      </span>
    );
  const img = /** @type {any} */ (piece.cutout ?? piece.worn ?? piece.images[0]);
  const sources = img.small ? { src: img.small, srcSet: `${img.small} 600w, ${img.url} ${img.w ?? 1200}w`, sizes: SIZES } : imgSources(img.url, SIZES);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- plain <img>, untouched (law 4)
    <img {...sources} alt="" width={img.w ?? 1200} height={img.h ?? 1500} loading={eager ? "eager" : "lazy"} decoding="async" />
  );
}

/**
 * @param {{ pieces: PieceDTO[], stands?: boolean, low?: boolean, eager?: boolean, vat?: boolean, level?: 2 | 3 }} props
 *   stands = shoes, bags and hats, on a shelf; low = shoes, whose shelf needs no headroom; eager = the first row of the page
 */
export function Hung({ pieces, stands = false, low = false, eager = false, vat = true, level = 2 }) {
  const H = level === 2 ? "h2" : "h3";
  return (
    <ul className={styles.rows} data-way={stands ? "shelf" : "bar"} data-low={low ? "" : undefined}>
      {pieces.map((p, i) => {
        const sizes = p.sizes.map((s) => s.label);
        const what = [p.colours.length > 1 ? `${p.colours.length} colours` : p.colours[0]?.name, sizes.length > 1 ? `${sizes[0]}–${sizes.at(-1)}` : sizes[0]];
        return (
          <li key={p.slug} data-photo={wayOf(p)}>
            <Link href={`/piece/${p.slug}`} className={styles.piece} prefetch={false}>
              <span className={styles.spot}>
                <Photo piece={p} eager={eager && i < 4} />
              </span>
              <H className={styles.name}>{p.name}</H>
              <span className={styles.what}>{what.filter(Boolean).join(" · ")}</span>
              <span className={styles.price}>
                <Price amount={p.price} compareAt={p.compareAt} vat={vat} />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

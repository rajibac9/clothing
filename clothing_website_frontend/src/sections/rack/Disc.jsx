/**
 * The round table things stand on (ADR 0030): a stone top in a steel hoop,
 * hung on three wires. Drawn here in CSS for the server's first picture;
 * src/scenes/table/stand.js draws the same one in 3D over it. Its shape comes
 * from ring.js; where it is and how big (--cx, --fy, --r, --cam), from the page.
 */

import { DISC, HOOP, WIRES } from "@/scenes/rack/index.js";
import styles from "./Disc.module.css";

const SHAPE = /** @type {any} */ ({ "--a": DISC.a, "--f": DISC.front, "--b": DISC.back, "--hoop": HOOP });

export function Disc() {
  return (
    <div className={styles.table} style={SHAPE} aria-hidden="true">
      {WIRES.map((w) => (
        <span key={w.x} className={styles.wire} style={/** @type {any} */ ({ "--wx": w.x, "--ws": w.s })} />
      ))}
      <span className={styles.hoop} />
      <span className={styles.top} data-disc />
    </div>
  );
}

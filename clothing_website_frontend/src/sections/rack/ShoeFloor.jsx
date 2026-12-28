/**
 * What a shoe floats over (ADR 0031), the same on the wheel and on its own page:
 * the wheel's two thin circles and a soft shadow. Decoration, hidden from screen
 * readers; where they are comes from the page (--u, --fx, --fy, --gw).
 */

import { CENTRE, INNER, RADIUS } from "@/scenes/rack/index.js";
import styles from "./ShoeFloor.module.css";

const SHAPE = /** @type {any} */ ({ "--radius": RADIUS, "--inner": INNER, "--mx": CENTRE.x, "--my": CENTRE.y });

/** @param {{ wheel?: boolean }} props wheel = on the wheel itself, which without JS is a flat shelf */
export function Circles({ wheel = false }) {
  const mark = wheel ? "" : undefined;
  return (
    <>
      <span className={styles.circle} style={SHAPE} aria-hidden="true" data-wheel-circle={mark} />
      <span className={`${styles.circle} ${styles.inner}`} style={SHAPE} aria-hidden="true" data-wheel-circle={mark} />
    </>
  );
}

/** @param {{ className?: string }} props */
export function Shade({ className = "" }) {
  return <span className={`${styles.shade} ${className}`} aria-hidden="true" data-shadow />;
}

/**
 * Front | Back: which side of a garment you are looking at (ADR 0029). Only
 * for a piece whose back the store photographed; whoever turns the garment
 * (src/scenes/rack/) listens for `data-side-button`.
 */

import styles from "./Sides.module.css";

/**
 * @param {{ name: string, away?: boolean, className?: string, photo?: { src: string, srcSet?: string, sizes?: string } }} props
 *   away = its back is towards you; photo = the back, for an engine that reads it from the page
 */
export function Sides({ name, away = false, className = "", photo }) {
  return (
    <div
      role="group"
      aria-label={`Side of ${name}`}
      className={`${styles.sides} ${className}`}
      data-sides
      data-src={photo?.src}
      data-srcset={photo?.srcSet}
      data-sizes={photo?.sizes}
    >
      <button type="button" aria-pressed={!away} data-side-button="front">
        Front
      </button>
      <button type="button" aria-pressed={away} data-side-button="back">
        Back
      </button>
    </div>
  );
}

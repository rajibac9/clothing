/**
 * One block of the walk: a pinned full-screen frame holding a stage (plates,
 * tint, anchored DOM) and the block's DOM (band, station, card). Scroll
 * length, stacking and the hard cut come from walk.module.css; the numbers
 * come from the story manifest through custom properties.
 */

import styles from "./walk.module.css";

const KIND = {
  street: styles.street,
  station: styles.stationBlock,
  cut: styles.cut,
  roof: styles.roof,
  loop: styles.loop,
};

/**
 * @param {{ block: import("@/worlds/stories/b-shutter/beats.js").Block, index: number,
 *           stage?: React.ReactNode, announce?: string, openAt?: number,
 *           vars?: Record<string, string>, label?: string, children?: React.ReactNode,
 *           slot?: string, lead?: number, threshold?: string }} props
 *   slot: "hero" marks the door station (its stock loads on hydration, BIBLE §7 step 5).
 *   lead: start loading this block's images this many blocks ahead (default 1, the next block).
 *   threshold: how the shop front opens on this block ("roll-up" | "fold", BIBLE §10).
 */
export function Block({ block, index, stage = null, announce, openAt, vars = {}, label, children, slot, lead, threshold }) {
  return (
    <div
      className={`${styles.block} ${KIND[block.kind]}`}
      style={/** @type {React.CSSProperties} */ ({ "--len": String(block.len), "--z": String(index + 1), ...vars })}
      data-block={block.id}
      data-beat={block.beats[0]}
      data-station={block.station}
      data-recipe={block.recipe}
      data-threshold={threshold}
      data-announce={announce}
      data-open-at={openAt === undefined ? undefined : String(openAt)}
      data-slot={slot}
      data-lead={lead === undefined ? undefined : String(lead)}
      role={label ? "region" : undefined}
      aria-label={label}
    >
      <div className={styles.frame}>
        {stage ? (
          <div className={styles.stage} aria-hidden="true">
            {stage}
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}

/**
 * The flat night layer over exterior plates only (BIBLE §4), capped per sky.
 * @param {{ caps: Readonly<Record<"predawn" | "day" | "evening" | "night", number>> }} props
 */
export function Tint({ caps }) {
  const vars = Object.fromEntries(Object.entries(caps).map(([k, v]) => [`--tint-${k}`, `${v}%`]));
  return <span className={styles.tint} style={vars} data-tint />;
}

/**
 * The walk container. Blocks inside it overlap and cut (story mode), or
 * stack (no scroll timelines, short screens).
 * @param {{ children: React.ReactNode }} props
 */
export function Walk({ children }) {
  return (
    <div className={styles.walk} data-walk>
      {children}
    </div>
  );
}

export { styles as walkStyles };

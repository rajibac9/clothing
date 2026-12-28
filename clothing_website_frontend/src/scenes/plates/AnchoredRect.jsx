/**
 * A DOM rectangle pinned to a place on a plate (BIBLE §8 "DOM rects
 * anchored to plates"): the signboard on K01 carries the store's name in its
 * own colours, as real text, above the night tint, so it is never tinted.
 */

import { cropVars } from "./crop.js";
import styles from "../walk.module.css";

/**
 * @param {{ rect: { x: number, y: number, w: number, h: number },
 *           crops: import("@/worlds/stories/b-shutter/plates.js").Crops,
 *           className?: string, children: React.ReactNode }} props
 */
export function AnchoredRect({ rect, crops, className = "", children }) {
  return (
    <div className={`${styles.anchored} ${className}`} style={cropVars(rect, crops)}>
      {children}
    </div>
  );
}

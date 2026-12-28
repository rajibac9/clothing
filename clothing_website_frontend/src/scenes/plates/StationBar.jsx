/**
 * Placeholder door bar / pipe rail for a station, drawn where the station
 * manifest hangs the garment: its lower edge sits on railY (44 px at 780),
 * so the hook tip touches it. Width is true scale (0.4 m bar, 1.0 m rail)
 * from the crop's metres per viewport. Replaced by the plate still at M4.
 */

import styles from "../walk.module.css";

const pc = (/** @type {number} */ n) => `${Math.round(n * 10000) / 100}%`;

/** Bar thickness on the wall, metres (iron bar / pipe). */
const THICK_M = 0.025;

/**
 * @param {{ station: import("@/worlds/stories/b-shutter/stations.js").StationSpec }} props
 */
export function StationBar({ station }) {
  const poses = station.anchor.desktop;
  const dx = poses.reduce((sum, p) => sum + p.x, 0) / poses.length;
  const { phone, desktop } = station.world;
  const vars = {
    "--bx": pc(station.anchor.phone.x),
    "--bw": pc(station.bar.width_m / phone.spanX_m),
    "--by": pc(station.anchor.phone.railY),
    "--bh": pc(THICK_M / phone.spanY_m),
    "--bxd": pc(dx),
    "--bwd": pc(station.bar.width_m / desktop.spanX_m),
    "--byd": pc(poses[0].railY),
    "--bhd": pc(THICK_M / desktop.spanY_m),
  };
  return <span className={styles.bar} style={/** @type {React.CSSProperties} */ (vars)} data-bar />;
}

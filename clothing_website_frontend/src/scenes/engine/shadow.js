/**
 * Wall-plane shadow offsets derived from the light, never hand-set
 * (BIBLE §3): a garment hung `standoff` in front of the wall, lit by a key
 * `grazing` degrees off the wall plane and `elevation` degrees up, casts its
 * shadow along the wall by standoff / tan(grazing) and down by
 * (standoff / sin(grazing)) · tan(elevation). Light from the left → the
 * shadow falls right.
 */

const RAD = Math.PI / 180;

/**
 * Offsets in metres on the wall.
 * @param {{ standoff_m: number }} shadow
 * @param {{ side: "left" | "right", grazing: number, elevation: number }} light
 * @returns {{ x_m: number, y_m: number }}
 */
export function shadowOffsetMetres(shadow, light) {
  const g = light.grazing * RAD;
  const along = shadow.standoff_m / Math.tan(g);
  const drop = (shadow.standoff_m / Math.sin(g)) * Math.tan(light.elevation * RAD);
  return { x_m: light.side === "left" ? along : -along, y_m: drop };
}

/**
 * Offsets as fractions of the viewport (x of width, y of height), from the
 * crop's metres per viewport.
 * @param {import("@/worlds/stories/b-shutter/stations.js").StationSpec} station
 * @param {"phone" | "desktop"} viewport
 * @returns {{ x: number, y: number }}
 */
export function shadowOffsetViewport(station, viewport) {
  const { x_m, y_m } = shadowOffsetMetres(station.shadow, station.light);
  const span = station.world[viewport];
  return { x: x_m / span.spanX_m, y: y_m / span.spanY_m };
}

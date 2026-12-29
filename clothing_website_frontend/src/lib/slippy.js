/** The arithmetic of a tiled web map: 256 px squares, doubling at each zoom. Pure. */

/** @typedef {[number, number]} LatLng latitude, longitude */

const TILE = 256;
export const MIN_ZOOM = 7;
export const MAX_ZOOM = 19;
/** Nepal, with a little room: a pin anywhere else is a mistake. */
export const NEPAL = Object.freeze({ south: 26.3, north: 30.5, west: 80, east: 88.3 });

/** @param {LatLng} at */
export const inNepal = ([lat, lng]) => lat >= NEPAL.south && lat <= NEPAL.north && lng >= NEPAL.west && lng <= NEPAL.east;

/** @param {LatLng} at @param {number} zoom @returns {{ x: number, y: number }} pixels on the whole world's map */
export function toPixels([lat, lng], zoom) {
  const size = TILE * 2 ** zoom;
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * size, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size };
}

/** @param {{ x: number, y: number }} p @param {number} zoom @returns {LatLng} */
export function toLatLng({ x, y }, zoom) {
  const size = TILE * 2 ** zoom;
  return [(Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / size))) * 180) / Math.PI, (x / size) * 360 - 180];
}

/** The map moved by a finger or a key: its new middle, kept in Nepal. @param {LatLng} at @param {number} zoom @param {number} dx @param {number} dy @returns {LatLng} */
export function moved(at, zoom, dx, dy) {
  const p = toPixels(at, zoom);
  const [lat, lng] = toLatLng({ x: p.x - dx, y: p.y - dy }, zoom);
  return [Math.min(NEPAL.north, Math.max(NEPAL.south, lat)), Math.min(NEPAL.east, Math.max(NEPAL.west, lng))];
}

/**
 * The tiles that cover a box with `at` in its middle; only those in sight.
 * @param {LatLng} at @param {number} zoom @param {number} width @param {number} height
 * @returns {{ key: string, x: number, y: number, z: number, left: number, top: number }[]}
 */
export function tilesFor(at, zoom, width, height) {
  const mid = toPixels(at, zoom);
  const left = mid.x - width / 2;
  const top = mid.y - height / 2;
  const tiles = [];
  for (let y = Math.floor(top / TILE); y * TILE < top + height; y++) {
    for (let x = Math.floor(left / TILE); x * TILE < left + width; x++) {
      tiles.push({ key: `${zoom}/${x}/${y}`, x, y, z: zoom, left: Math.round(x * TILE - left), top: Math.round(y * TILE - top) });
    }
  }
  return tiles;
}

/** Straight-line distance in km. @param {LatLng} a @param {LatLng} b */
export function kmBetween(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * Station manifest for B (BIBLE §3, CROSS_REVIEW engine schema).
 *
 * The garment is a DOM <img> placed in vw/vh from these numbers; the plate
 * behind it draws the wall and the bar or rail. Shadow offsets are derived
 * by the engine from { standoff, grazing, elevation } and the crop's metres
 * per viewport (src/scenes/engine/shadow.js); nothing here is a hand-set
 * offset. `poses` repeat by index (collection[n] → poses[n % poses.length]).
 */

/**
 * @typedef {{
 *   id: string, key: string, plate: string, crop: "wall" | "bayB",
 *   hold: "still", enter: "settle",
 *   anchor: { mode: "hang", phone: { x: number, railY: number }, desktop: { x: number, railY: number }[] },
 *   garment: { phone: { boxTopPx: number, boxH: number }, desktop: { maxH: number, maxW: number } },
 *   world: { phone: { spanX_m: number, spanY_m: number }, desktop: { spanX_m: number, spanY_m: number } },
 *   bar: { width_m: number },
 *   light: { side: "left" | "right", grazing: number, elevation: number },
 *   shadow: { plane: "wall", standoff_m: number, softness: number, opacity: number },
 *   dock: { phone: "bottom", desktop: "side", fill: "veil" },
 *   runtimeLight: false,
 * }} StationSpec
 */

const WALL_WORLD = Object.freeze({ phone: { spanX_m: 0.6, spanY_m: 1.2 }, desktop: { spanX_m: 1.58, spanY_m: 0.99 } });
const GARMENT = Object.freeze({ phone: { boxTopPx: 44, boxH: 554 }, desktop: { maxH: 720, maxW: 624 } });
const SHADOW = Object.freeze({ plane: /** @type {const} */ ("wall"), standoff_m: 0.06, softness: 0.6, opacity: 0.28 });
const DOCK = Object.freeze({ phone: /** @type {const} */ ("bottom"), desktop: /** @type {const} */ ("side"), fill: /** @type {const} */ ("veil") });

/** @type {Readonly<Record<string, StationSpec>>} */
export const STATIONS = Object.freeze({
  door: {
    id: "door",
    key: "K02",
    plate: "P3",
    crop: "wall",
    hold: "still",
    enter: "settle",
    // desktop x 0.50 (was 0.36): one master, so phone and desktop share the bar (BIBLE rev 1.1)
    anchor: { mode: "hang", phone: { x: 0.5, railY: 0.0564 }, desktop: [{ x: 0.5, railY: 0.08 }] },
    garment: GARMENT,
    world: WALL_WORLD,
    bar: { width_m: 0.4 },
    light: { side: "left", grazing: 20, elevation: 25 },
    shadow: SHADOW,
    dock: DOCK,
    runtimeLight: false,
  },
  "rail-a": {
    id: "rail-a",
    key: "K03",
    plate: "P4",
    crop: "wall",
    hold: "still",
    enter: "settle",
    anchor: {
      mode: "hang",
      phone: { x: 0.5, railY: 0.0564 },
      desktop: [
        { x: 0.36, railY: 0.08 },
        { x: 0.62, railY: 0.08 },
      ],
    },
    garment: GARMENT,
    world: WALL_WORLD,
    bar: { width_m: 1.0 },
    light: { side: "left", grazing: 15, elevation: 22 },
    shadow: SHADOW,
    dock: DOCK,
    runtimeLight: false,
  },
  "rail-b": {
    id: "rail-b",
    key: "K04",
    plate: "P4B",
    crop: "bayB",
    hold: "still",
    enter: "settle",
    anchor: { mode: "hang", phone: { x: 0.44, railY: 0.0564 }, desktop: [{ x: 0.58, railY: 0.08 }] },
    garment: GARMENT,
    world: WALL_WORLD,
    bar: { width_m: 1.0 },
    light: { side: "left", grazing: 15, elevation: 22 },
    shadow: SHADOW,
    dock: DOCK,
    runtimeLight: false,
  },
});

/**
 * Light quality per dressing (BIBLE §3, rev 1.2). The side never changes (one
 * raking key from the left); softness and grazing do. Softness is baked into
 * the shadow mask at publish (scripts/bake-shadow.mjs); grazing feeds the
 * derived offsets (src/scenes/engine/shadow.js). `ev` is the plate exposure
 * the prompts ask for, recorded here so QA can read it.
 * @type {Readonly<Record<"concrete" | "textile", { quality: "hard" | "soft", softness: number, grazing: { door: number, bays: number }, ev: number }>>}
 */
export const LIGHT = Object.freeze({
  concrete: { quality: "hard", softness: 0.4, grazing: { door: 20, bays: 15 }, ev: 0 },
  textile: { quality: "soft", softness: 0.8, grazing: { door: 25, bays: 25 }, ev: -0.3 },
});

/**
 * A station lit for a dressing: the same spec with that dressing's grazing
 * and shadow softness. Unknown or missing dressing → concrete.
 * @param {StationSpec} spec
 * @param {string | undefined} dressing
 * @returns {StationSpec}
 */
export function litStation(spec, dressing) {
  const light = LIGHT[/** @type {keyof typeof LIGHT} */ (dressing)] ?? LIGHT.concrete;
  const grazing = spec.id === "door" ? light.grazing.door : light.grazing.bays;
  return { ...spec, light: { ...spec.light, grazing }, shadow: { ...spec.shadow, softness: light.softness } };
}

/**
 * The light a station shows, as one readable token for tests and QA:
 * "hard 0.4 / 20°".
 * @param {StationSpec} lit A station from litStation().
 */
export function lightLabel(lit) {
  const quality = lit.shadow.softness >= 0.6 ? "soft" : "hard";
  return `${quality} ${lit.shadow.softness} / ${lit.light.grazing}°`;
}

/**
 * Pose for the n-th use of a station (rail-a alternates 0.36 / 0.62 on desktop).
 * @param {StationSpec} station
 * @param {number} n
 * @returns {{ x: number, railY: number }}
 */
export function desktopPose(station, n) {
  const poses = station.anchor.desktop;
  return poses[((n % poses.length) + poses.length) % poses.length];
}

/** Wide-garment rule (DESIGN_SYSTEM §4, BIBLE §3), r = width / height of the cut-out. */
export const WIDE = Object.freeze({ noCrop: 0.714, heightBound: 0.8, maxBleed: 0.06, maxHook: 0.12 });

/**
 * Whether a cut-out may hang on a station. Unknown aspect is allowed (the
 * cut-out check measures it at publish; the box uses contain, so nothing is
 * cropped either way).
 * @param {{ aspect?: number | null, w?: number | null, h?: number | null } | null | undefined} image
 * @returns {"fits" | "height-bound" | "off-station"}
 */
export function stationFit(image) {
  const r = image?.aspect ?? (image?.w && image?.h ? image.w / image.h : null);
  if (r === null || r <= WIDE.noCrop) return "fits";
  return r <= WIDE.heightBound ? "height-bound" : "off-station";
}

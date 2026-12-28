/**
 * Plate manifest for B, "The Shutter" (BIBLE §2, §4, §6).
 *
 * A plate is one depth layer of a keyframe. Until M4 approves real stills,
 * every plate is a **placeholder**: flat token-colour shapes drawn by code in
 * the key's master coordinates (0–1000, square master, y down), with the
 * Bible geometry (opening, signboard, bars, rails, parapet) so layout and
 * registration are honest. `src` stays null until an approved, generated
 * still exists (story/APPROVALS.md). Placeholders are not generated assets.
 *
 * Shapes are data: { t: "rect", x, y, w, h, tone, mix?, id? } or
 * { t: "ribs", x, y, w, h, gap, tone, mix? } (horizontal corrugations).
 * `tone` is one of the four tokens; `mix` blends it into --ground (percent of
 * the tone). The renderer never invents geometry.
 */

/** @typedef {"ground" | "ink" | "stone" | "earth"} Tone */
/**
 * @typedef {{ t: "rect", x: number, y: number, w: number, h: number, tone: Tone, mix?: number, id?: string }
 *   | { t: "ribs", x: number, y: number, w: number, h: number, gap: number, tone: Tone, mix?: number }} Shape
 */
/** @typedef {{ x0: number, x1: number, y0: number, y1: number }} Crop Master-normalised window, y down. */
/** @typedef {{ phone: Crop, desktop: Crop }} Crops */
/**
 * @typedef {{
 *   id: string, key: string, label: string, runtimeLight: boolean,
 *   src: import("../plate-manifest.js").PlateSrc | null,
 *   shapes: Shape[],
 *   clip?: { x: number, y: number, w: number, h: number },
 *   motion?: "shutter" | "push",
 *   extent?: { y1: number },
 * }} Plate
 * `clip` keeps a moving layer inside its hole (the shutter in the opening);
 * `motion` names what code moves: "shutter" = translateY by the raised
 * fraction of the clip height; "push" = translateY by the block's push.
 * `extent` = how far the authored layer runs below the master square, in
 * master widths (P6 is authored 40% taller, BIBLE K08), so exports keep it.
 */

/** Crop windows per keyframe (BIBLE §2). */
export const CROPS = Object.freeze({
  /** K01 street, K11 loop, and the roof (same 28 mm framing). */
  street: { phone: { x0: 0.3, x1: 0.7, y0: 0.2, y1: 1 }, desktop: { x0: 0.1, x1: 0.9, y0: 0.228, y1: 0.728 } },
  /** K02 door bar and K03 bay A. */
  wall: { phone: { x0: 0.31, x1: 0.69, y0: 0.077, y1: 0.837 }, desktop: { x0: 0, x1: 1, y0: 0.07, y1: 0.695 } },
  /** K04 bay B: the post/column sits at the phone frame's right edge. */
  bayB: { phone: { x0: 0.45, x1: 0.83, y0: 0.077, y1: 0.837 }, desktop: { x0: 0, x1: 1, y0: 0.07, y1: 0.695 } },
  /**
   * K06 the tailor's table (B4a and /atelier). Same export shapes as every
   * plate (phone 1:2, desktop 1.6:1); the phone window holds the machine and
   * the bare middle of the table, and the cut shows it as a band (AtelierTable).
   */
  table: { phone: { x0: 0.25, x1: 0.65, y0: 0.15, y1: 0.95 }, desktop: { x0: 0.1, x1: 0.9, y0: 0.33, y1: 0.83 } },
});

/**
 * K01 geometry in master units (8.9 m master, 112.4 units/m, floor y 664).
 * Opening 2.4 × 2.6 m; piers 0.4 m; shutter box 2.60–2.85 m; signboard
 * 2.90–3.40 m (3.2 m wide); slab edge 3.55 m. Phone: board y 80–135 px,
 * opening y 167–452 px at 390×780 (BIBLE §2 K01).
 */
export const K01 = Object.freeze({
  opening: { x: 365, y: 372, w: 270, h: 292 },
  board: { x: 320, y: 282, w: 360, h: 56 },
  box: { x: 365, y: 344, w: 270, h: 28 },
  floorY: 664,
});

/** Station walls: rail top 2.05 m sits at master y 120 (railY 0.0564 phone, 0.080 desktop). */
const WALL_RAIL_Y = 120;

/** @type {Readonly<Record<string, Plate>>} */
export const PLATES = Object.freeze({
  // K01b: the street with the shutter up and the interior lit (opening inpainted).
  P1: {
    id: "P1",
    key: "K01",
    label: "Street, shutter up, interior",
    runtimeLight: true,
    src: null,
    shapes: [
      { t: "rect", x: 0, y: 0, w: 1000, h: 1000, tone: "stone", mix: 34 }, // plaster facade, open shade
      { t: "rect", x: 0, y: 250, w: 1000, h: 15, tone: "ink", mix: 22 }, // slab edge 3.55 m
      // neighbours' closed shutters, always down
      { t: "ribs", x: 30, y: 372, w: 270, h: 292, gap: 9, tone: "stone", mix: 70 },
      { t: "ribs", x: 700, y: 372, w: 270, h: 292, gap: 9, tone: "stone", mix: 70 },
      { t: "rect", x: 320, y: 372, w: 45, h: 292, tone: "stone", mix: 48 }, // left pier (lit edge)
      { t: "rect", x: 635, y: 372, w: 45, h: 292, tone: "stone", mix: 58 }, // right pier
      // interior through the opening: dim back wall, counter edge
      { t: "rect", x: 365, y: 372, w: 270, h: 292, tone: "earth", mix: 30, id: "interior" },
      { t: "rect", x: 365, y: 560, w: 270, h: 104, tone: "earth", mix: 46 }, // counter
      { t: "rect", x: 365, y: 556, w: 270, h: 6, tone: "ink", mix: 40 }, // counter edge
      // the blank enamel board sits under the DOM signboard
      { t: "rect", x: 320, y: 282, w: 360, h: 56, tone: "ground", mix: 100, id: "board" },
      { t: "rect", x: 365, y: 344, w: 270, h: 28, tone: "ink", mix: 62 }, // shutter box (rolled)
      // paving, drain slab and kerb; shadows fall right
      { t: "rect", x: 0, y: 664, w: 1000, h: 336, tone: "stone", mix: 52 },
      { t: "rect", x: 0, y: 664, w: 1000, h: 34, tone: "stone", mix: 68 }, // drain slab
      { t: "rect", x: 0, y: 810, w: 1000, h: 10, tone: "ink", mix: 30 }, // kerb edge
    ],
  },
  // K01a split: the shutter alone, clipped to the opening; moved by code.
  P2: {
    id: "P2",
    key: "K01",
    label: "The shutter",
    runtimeLight: true,
    src: null,
    clip: { x: 365, y: 372, w: 270, h: 292 },
    motion: "shutter",
    shapes: [
      { t: "ribs", x: 365, y: 372, w: 270, h: 292, gap: 9, tone: "stone", mix: 76 },
      { t: "rect", x: 365, y: 652, w: 270, h: 12, tone: "ink", mix: 48 }, // bottom rail and lock
      { t: "rect", x: 492, y: 640, w: 16, h: 12, tone: "ink", mix: 70 },
    ],
  },
  // K02: door bar wall. The 40 cm bar is drawn by the station at its anchor.
  P3: {
    id: "P3",
    key: "K02",
    label: "Door bar wall",
    runtimeLight: false,
    src: null,
    shapes: [
      { t: "rect", x: 0, y: 0, w: 1000, h: 1000, tone: "stone", mix: 26 },
      { t: "rect", x: 0, y: 0, w: 70, h: 1000, tone: "ground", mix: 100 }, // pier inner edge catching light
      { t: "rect", x: 0, y: 0, w: 160, h: 40, tone: "ink", mix: 50 }, // rolled shutter bottom rail (desktop only)
      { t: "rect", x: 600, y: 0, w: 400, h: 1000, tone: "stone", mix: 34 }, // ~1 EV falloff left→right
    ],
  },
  // K03: bay A, empty 1.0 m pipe rail, dado band below 0.90 m.
  P4: {
    id: "P4",
    key: "K03",
    label: "Bay A, the rail",
    runtimeLight: false,
    src: null,
    shapes: [
      { t: "rect", x: 0, y: 0, w: 1000, h: 1000, tone: "stone", mix: 30 },
      { t: "rect", x: 0, y: 848, w: 1000, h: 152, tone: "stone", mix: 44 }, // dado band
      { t: "rect", x: 0, y: 844, w: 1000, h: 4, tone: "ink", mix: 24 },
      { t: "rect", x: 650, y: 0, w: 350, h: 1000, tone: "stone", mix: 38 },
    ],
  },
  // K04: bay B, column (concrete) / sal post (textile) at the phone frame's right edge.
  P4B: {
    id: "P4B",
    key: "K04",
    label: "Bay B, by the column",
    runtimeLight: false,
    src: null,
    shapes: [
      { t: "rect", x: 0, y: 0, w: 1000, h: 1000, tone: "stone", mix: 36 },
      { t: "rect", x: 790, y: 0, w: 95, h: 1000, tone: "stone", mix: 22 }, // column / post, left face brightest
      { t: "rect", x: 885, y: 0, w: 30, h: 1000, tone: "stone", mix: 52 },
    ],
  },
  // K09 far layer: sky, ridge, mid roofs with two black water tanks.
  P5: {
    id: "P5",
    key: "K09",
    label: "Valley at dusk",
    runtimeLight: true,
    src: null,
    motion: "push",
    shapes: [
      { t: "rect", x: 0, y: 0, w: 1000, h: 1000, tone: "earth", mix: 22 }, // sky, low sun out of frame left
      { t: "rect", x: 0, y: 520, w: 1000, h: 480, tone: "stone", mix: 50 }, // ridge
      { t: "rect", x: 0, y: 640, w: 1000, h: 360, tone: "stone", mix: 64 }, // mid roofs
      { t: "rect", x: 360, y: 600, w: 46, h: 44, tone: "ink", mix: 80 }, // water tank
      { t: "rect", x: 610, y: 612, w: 40, h: 40, tone: "ink", mix: 80 }, // water tank
    ],
  },
  // K09 near layer: parapet with one clay pot (authored 40% taller, BIBLE K08).
  P6: {
    id: "P6",
    key: "K09",
    label: "Parapet and pot",
    runtimeLight: true,
    src: null,
    motion: "push",
    extent: { y1: 1.4 },
    shapes: [
      { t: "rect", x: 0, y: 920, w: 1000, h: 480, tone: "stone", mix: 42 }, // parapet, extends below the frame
      { t: "rect", x: 0, y: 912, w: 1000, h: 14, tone: "ground", mix: 100 }, // lit cap
      { t: "rect", x: 404, y: 860, w: 56, h: 52, tone: "earth", mix: 80 }, // clay pot
      { t: "rect", x: 422, y: 828, w: 20, h: 32, tone: "ink", mix: 46 }, // tulsi
    ],
  },
  // K06: the tailor's table, door light from the left at −1 EV. The right half
  // of the table stays bare (PROMPTS acceptance: nothing readable as stock).
  P7: {
    id: "P7",
    key: "K06",
    label: "The tailor's table",
    runtimeLight: false,
    src: null,
    shapes: [
      { t: "rect", x: 0, y: 0, w: 1000, h: 1000, tone: "stone", mix: 30 }, // wall
      { t: "rect", x: 0, y: 0, w: 90, h: 1000, tone: "stone", mix: 20 }, // door light on the left
      { t: "rect", x: 0, y: 760, w: 1000, h: 240, tone: "stone", mix: 46 }, // floor
      { t: "rect", x: 120, y: 560, w: 760, h: 26, tone: "earth", mix: 62 }, // sal table top
      { t: "rect", x: 120, y: 556, w: 760, h: 4, tone: "ground", mix: 100 }, // lit edge
      { t: "rect", x: 140, y: 586, w: 26, h: 174, tone: "earth", mix: 72 }, // leg
      { t: "rect", x: 834, y: 586, w: 26, h: 174, tone: "earth", mix: 72 }, // leg
      { t: "rect", x: 270, y: 452, w: 150, h: 108, tone: "ink", mix: 82 }, // treadle machine head, no decal
      { t: "rect", x: 270, y: 430, w: 40, h: 22, tone: "ink", mix: 82 }, // spool pin
      { t: "rect", x: 250, y: 726, w: 190, h: 16, tone: "ink", mix: 70 }, // treadle
      { t: "rect", x: 440, y: 552, w: 120, h: 6, tone: "ground", mix: 80 }, // yardstick
      { t: "rect", x: 600, y: 680, w: 90, h: 80, tone: "earth", mix: 40 }, // mudha
    ],
  },
});

/** Wall stations draw their bar/rail at this master y (bar lower edge at the hook tip). */
export { WALL_RAIL_Y };

/**
 * Export sizes for real plates (ADR 0016): phone 540×1080 (decoded ≈ 2.3 MB,
 * BIBLE §6), desktop 1600×1000 (ADR 0008 hold stills). Heights grow with a
 * plate's extent.
 */
export const PLATE_EXPORT = Object.freeze({ phone: { width: 540, height: 1080 }, desktop: { width: 1600, height: 1000 } });

/** Which crop each plate is seen through (BIBLE §2). */
export const PLATE_CROP = Object.freeze({ P1: "street", P2: "street", P3: "wall", P4: "wall", P4B: "bayB", P5: "street", P6: "street", P7: "table" });

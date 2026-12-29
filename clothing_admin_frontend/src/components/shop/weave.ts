/** A small piece of Dhaka cloth for every shop, worked out from its name: the
 * same name is always the same cloth, and two shops in a list look different. */

export interface Cloth {
  ground: string;
  thread: string;
  accent: string;
}

/** Colours of the dyes, each dark enough for ivory letters. */
const CLOTHS: Cloth[] = [
  { ground: "#7d1d2b", thread: "#efb243", accent: "#f7ead0" },
  { ground: "#1d3179", thread: "#ea6a4b", accent: "#f5e9d2" },
  { ground: "#145040", thread: "#efb243", accent: "#f3ead6" },
  { ground: "#24211f", thread: "#e4573d", accent: "#efb243" },
  { ground: "#9a5407", thread: "#4d1119", accent: "#ffe9bf" },
  { ground: "#54204f", thread: "#f08f62", accent: "#f6e6d8" },
  { ground: "#0f5866", thread: "#f3c969", accent: "#f6efe0" },
  { ground: "#a01b54", thread: "#ffd073", accent: "#fbe9ee" },
  { ground: "#8a3514", thread: "#f4cf92", accent: "#17223d" },
  { ground: "#35466b", thread: "#ffab7a", accent: "#f1ece1" },
];

/** Before there is a name: undyed thread. */
export const UNDYED: Cloth = { ground: "#4a505e", thread: "#6d7483", accent: "#868d9b" };

/** FNV-1a: short, and spreads names that differ by one letter. */
export function seedOf(name: string): number {
  let h = 0x811c9dc5;
  for (const c of name.trim().toLowerCase()) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193);
  // The last letters alone would decide the low bits.
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 0;
}

export function clothOf(name: string): Cloth {
  return name.trim() ? CLOTHS[seedOf(name) % CLOTHS.length] : UNDYED;
}

export const LOOM = 10;

/** 0 is the ground, 1 the thread, 2 the accent. The diamond is the same on all four sides. */
export function weaveOf(name: string): number[][] {
  let n = seedOf(name) || 1;
  const next = () => {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    return n >>> 0;
  };
  const half = LOOM / 2;
  // How far from the middle, in steps along the threads, decides the colour. Bands of one
  // or two threads with ground between them: bold enough to know at the size of a letter.
  const rings = next() % 2 ? [2, 2] : [2, 0];
  while (rings.length < LOOM) {
    const colour = rings[rings.length - 1] ? 0 : next() % 5 === 0 ? 2 : 1;
    for (let i = colour ? next() % 3 : next() % 2; i >= 0; i--) rings.push(colour);
  }
  const cross = next() % 4;
  return Array.from({ length: LOOM }, (_, y) =>
    Array.from({ length: LOOM }, (_, x) => {
      const down = y < half ? half - 1 - y : y - half;
      const along = x < half ? half - 1 - x : x - half;
      if (cross === 1 && down === along && down > 1) return 2;
      if (cross === 3 && down + along > half + 1 && (down + along) % 2) return 1;
      if (cross === 2 && (down === 0 || along === 0) && down + along > 2) return 1;
      return rings[down + along];
    }),
  );
}

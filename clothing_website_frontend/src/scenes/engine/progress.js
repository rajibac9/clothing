/**
 * Pure scroll maths for the walk (no DOM), shared by the engine and tests.
 * A block is a pinned frame of one screen plus `len` screens of scroll.
 */

/**
 * Progress through a pinned block: 0 when its top reaches the top of the
 * viewport, 1 when its frame is about to unpin.
 * @param {number} top Block top relative to the viewport, px.
 * @param {number} height Block height, px.
 * @param {number} viewport Viewport height, px.
 * @returns {number}
 */
export function pinProgress(top, height, viewport) {
  const length = height - viewport;
  if (length <= 0) return top <= 0 ? 1 : 0;
  return Math.min(1, Math.max(0, -top / length));
}

/**
 * Index of the block on screen: the last one whose top has reached the top
 * of the viewport (blocks overlap, later ones on top). -1 before the first.
 * @param {number[]} tops Block tops relative to the viewport, px, in order.
 * @returns {number}
 */
export function activeIndex(tops) {
  let at = -1;
  for (let i = 0; i < tops.length; i++) if (tops[i] <= 1) at = i;
  return at;
}

/**
 * Shutter position (fraction raised) inside a block (BIBLE §4, STORYBOARD B1/B8).
 * @param {"shutter-rise" | "shutter-fall"} move
 * @param {number} p Block progress 0–1.
 * @param {{ open: boolean, riseShare: number }} o riseShare = rise screens / block len.
 * @returns {number}
 */
export function shutterAt(move, p, { open, riseShare }) {
  const rest = open ? 0.15 : 0;
  if (move === "shutter-fall") return 1 - (1 - rest) * p;
  const q = riseShare > 0 ? Math.min(1, p / riseShare) : 1;
  return rest + (1 - rest) * q;
}

/**
 * Blocks whose images should start loading now (BIBLE §7 steps 6, 7, 9):
 * always the next block; a block with a longer lead (the roof, from about
 * 70% of the rail section) as soon as it is within its lead. Save-Data or
 * 2G: only the next block.
 * @param {number} current index of the block on screen (-1 before the walk)
 * @param {number[]} leads per block, ≥ 1
 * @param {boolean} saveData
 * @returns {number[]}
 */
export function warmBlocks(current, leads, saveData) {
  const out = [];
  for (let j = current + 1; j < leads.length; j++) {
    const lead = saveData ? 1 : Math.max(1, leads[j] || 1);
    if (j - current <= lead) out.push(j);
  }
  return out;
}


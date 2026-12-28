/**
 * Native scroll → walk state. CSS scroll-driven timelines move the plates
 * (walk.module.css); this only reads where the shopper is, so the store,
 * the aria-live line, prefetch and the reduced-motion cross-fades know.
 * One passive listener, one rAF per frame, no layout writes besides
 * data attributes on the blocks.
 */

import { activeIndex, pinProgress } from "./progress.js";
import { setEngineState } from "./store.js";

/**
 * Watch the blocks under `root` ([data-block]). Sets `data-on` on the block
 * on screen and `data-open` on blocks whose progress passed `data-open-at`.
 * @param {Element} root
 * @param {(block: HTMLElement | null, index: number, blocks: HTMLElement[]) => void} onBlock Called when the block on screen changes.
 * @returns {() => void} stop
 */
export function startWalk(root, onBlock) {
  const blocks = /** @type {HTMLElement[]} */ ([...root.querySelectorAll("[data-block]")]);
  let raf = 0;
  let current = -2;

  const frame = () => {
    raf = 0;
    const rects = blocks.map((b) => b.getBoundingClientRect());
    const i = activeIndex(rects.map((r) => r.top));
    const block = blocks[i] ?? null;
    const progress = block ? pinProgress(rects[i].top, rects[i].height, innerHeight) : 0;
    blocks.forEach((b, j) => {
      b.toggleAttribute("data-on", j === i);
      const at = Number(b.dataset.openAt);
      if (!Number.isNaN(at)) b.toggleAttribute("data-open", j < i || (j === i && progress >= at));
    });
    if (i !== current) {
      current = i;
      onBlock(block, i, blocks);
    }
    setEngineState({
      progress,
      block: block?.dataset.block ?? null,
      beat: block?.dataset.beat ?? null,
      station: block?.dataset.station ?? null,
    });
  };
  const queue = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };

  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  queue();
  return () => {
    removeEventListener("scroll", queue);
    removeEventListener("resize", queue);
    if (raf) cancelAnimationFrame(raf);
  };
}

"use client";

/**
 * Progressive enhancement for the server-rendered Dock form. Renders nothing
 * visible; it finds its form and:
 * - reveals Add to Bag and adds the chosen variant to the bag;
 * - reveals Buy now, which puts it in the bag if it isn't there and opens the checkout;
 * - refreshes stock live (/api/storefront/stock, no-store) so a size that sold
 *   out since the page was cached cannot be ordered;
 * - clears a size chosen under another colour;
 * - says "Choose a size" instead of the browser's silent block;
 * - for a shop that takes orders on Viber (which can't be sent a ready
 *   message), copies the order so it can be pasted into the chat.
 * DOM updates are deliberate: the markup stays server-rendered and the
 * island stays a few hundred bytes (pre-3D JS budget, research/deps/next.md).
 */

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { addToBag, getBag } from "@/features/bag/store.js";
import { setEngineState } from "@/scenes/index.js";
import { liveStock } from "./stock.js";

const STATUS_TEXT = { in_stock: "in stock", low_stock: "few left", out_of_stock: "gone" };

/** Coming back to the tab after this long, stock is asked for again. */
const STALE_MS = 60_000;

export function DockIsland() {
  const anchor = useRef(/** @type {HTMLSpanElement | null} */ (null));
  const router = useRouter();

  useEffect(() => {
    const form = anchor.current?.closest("form");
    if (!form) return;
    const slug = form.dataset.piece ?? "";
    const preorder = form.hasAttribute("data-preorder");
    const note = /** @type {HTMLElement | null} */ (form.querySelector("[data-stock-note]"));
    const add = /** @type {HTMLButtonElement | null} */ (form.querySelector("[data-add]"));
    const sizes = () => /** @type {HTMLInputElement[]} */ ([...form.querySelectorAll("input[data-variant]")]);
    const chosen = () => sizes().find((i) => i.checked) ?? null;
    const say = (/** @type {string} */ text) => note && (note.textContent = text);

    const describe = () => {
      const c = chosen();
      const n = Number(c?.dataset.available ?? 0);
      say(c && c.closest("[data-status]")?.getAttribute("data-status") === "low_stock" ? `${n} left${c.dataset.size && ` in ${c.dataset.size}`}` : "");
    };
    const needSize = () => {
      say("Choose a size");
      sizes().find((i) => !i.disabled && i.offsetParent !== null)?.focus();
    };

    form.noValidate = true;
    if (add) add.hidden = false;
    const buy = /** @type {HTMLButtonElement | null} */ (form.querySelector("[data-buy]"));
    if (buy) {
      buy.hidden = false;
      buy.parentElement?.setAttribute("data-sells", "");
    }

    const onChange = (/** @type {Event} */ e) => {
      const t = /** @type {HTMLInputElement} */ (e.target);
      if (t.dataset.ci !== undefined) sizes().forEach((i) => (i.checked = false));
      describe();
    };
    const onSubmit = (/** @type {SubmitEvent} */ e) => {
      if (!chosen()) {
        e.preventDefault();
        needSize();
      }
    };
    /** @returns {ReturnType<typeof addToBag> | void} */
    const onAdd = () => {
      const c = chosen();
      if (!c) return needSize();
      const n = Number(c.dataset.available ?? 0);
      const what = c.dataset.size;
      // a piece made to order isn't limited by what is on the shelf
      const added = addToBag(slug, c.dataset.variant ?? "", preorder ? undefined : n);
      if (added === "added") setEngineState({ picked: `${slug}#${Date.now()}` }); // its garment answers (ADR 0026)
      say({ added: `Added ${what || "it"} to the bag`, most: n < 5 && !preorder ? `All we have${what && ` in ${what}`}` : "5 is the most per bag", full: "The bag is full (20 lines)",
        blocked: "Can’t save a bag here" }[added]);
      return added;
    };
    const onBuy = () => {
      const c = chosen();
      if (!c) return needSize();
      const there = getBag().some((i) => i.variant === c.dataset.variant); // added a moment ago: one is enough
      if (there || onAdd() === "added") router.push("/checkout");
    };
    const viber = /** @type {HTMLAnchorElement | null} */ (form.querySelector("[data-viber]"));
    const onViber = (/** @type {MouseEvent} */ e) => {
      const c = chosen();
      if (!c) {
        e.preventDefault();
        return needSize();
      }
      navigator.clipboard?.writeText(c.value).then(() => say("Copied: paste in Viber"), () => {});
    };

    form.addEventListener("change", onChange);
    form.addEventListener("submit", onSubmit);
    add?.addEventListener("click", onAdd);
    buy?.addEventListener("click", onBuy);
    viber?.addEventListener("click", onViber);

    let live = true;
    let asked = 0;
    // BIBLE §7: the hero's stock on hydration, high priority, ahead of images;
    // a walk station's stock when its block comes into view. Off the walk
    // (piece page, rail page) it loads at once.
    const block = /** @type {HTMLElement | null} */ (form.closest("[data-block]"));
    const now = !block || block.dataset.slot === "hero";
    /** @type {IntersectionObserver | null} */
    let watch = null;
    const load = async () => {
      asked = Date.now();
      const variants = await liveStock(slug, now);
      if (!live || !variants) return;
      const had = chosen();
      for (const input of sizes()) {
        // a size the owner has taken down since is gone too
        const at = variants[input.dataset.variant ?? ""] ?? { status: /** @type {const} */ ("out_of_stock"), available: 0 };
        const pill = input.closest("[data-status]");
        pill?.setAttribute("data-status", at.status);
        input.dataset.available = String(at.available);
        const gone = at.status === "out_of_stock" && !preorder;
        input.disabled = gone;
        input.required = !gone;
        if (gone) input.checked = false;
        const text = pill?.querySelector("[data-status-text]");
        if (text) text.textContent = `, ${at.status === "out_of_stock" && preorder ? "made to order" : STATUS_TEXT[at.status]}`;
      }
      // refresh "N left in M" for a chosen size; never wipe a "Choose a size" prompt
      if (chosen()) describe();
      else if (had) say(`${had.dataset.size || "It"} just sold out`);
    };
    const onBack = () => {
      if (document.visibilityState === "visible" && asked && Date.now() - asked > STALE_MS) load();
    };
    document.addEventListener("visibilitychange", onBack);
    if (now || typeof IntersectionObserver === "undefined") load();
    else {
      watch = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        watch?.disconnect();
        load();
      });
      watch.observe(block);
    }

    return () => {
      watch?.disconnect();
      live = false;
      document.removeEventListener("visibilitychange", onBack);
      viber?.removeEventListener("click", onViber);
      form.removeEventListener("change", onChange);
      form.removeEventListener("submit", onSubmit);
      add?.removeEventListener("click", onAdd);
      buy?.removeEventListener("click", onBuy);
    };
  }, [router]);

  return <span ref={anchor} hidden />;
}

// Loading order (BIBLE §7) on the walk: the hero's stock on hydration, a
// rail station's stock only when its block comes near, images warmed one
// block ahead (the roof three blocks ahead), and Save-Data narrowing that to
// the next block. Real plates don't exist yet (ADR 0016), so image warming is
// checked with probe <img loading="lazy"> elements placed in the blocks.
import { expect, test } from "@playwright/test";

test.skip(({ javaScriptEnabled }) => javaScriptEnabled === false, "loading order is an enhancement; no-JS loads everything plainly");

/** @param {import("@playwright/test").Page} page @param {number} y */
async function scrollExact(page, y) {
  await page.evaluate((top) => {
    document.documentElement.style.scrollSnapType = "none";
    window.scrollTo({ top, behavior: "instant" });
  }, Math.round(y));
  await page.waitForTimeout(150);
}

/** @param {import("@playwright/test").Page} page @param {string} block */
const pieceIn = (page, block) => page.$eval(`[data-block="${block}"] form[data-piece]`, (f) => /** @type {HTMLFormElement} */ (f).dataset.piece ?? "");

/** Probes go in after hydration (the engine marks <html>), or React would drop them. @param {import("@playwright/test").Page} page @param {string[]} ids */
const addProbes = async (page, ids) => {
  await expect(page.locator("html")).toHaveAttribute("data-engine", "t0");
  await page.evaluate((list) => {
    for (const id of list) {
      const img = document.createElement("img");
      img.loading = "lazy";
      img.alt = "";
      img.dataset.probe = id;
      document.querySelector(`[data-block="${id}"] > div`)?.append(img);
    }
  }, ids);
};

/** @param {import("@playwright/test").Page} page @param {string} id */
const probe = (page, id) => page.$eval(`img[data-probe="${id}"]`, (i) => /** @type {HTMLImageElement} */ (i).loading);

test("stock: the hero's on hydration (high priority); a rail station's only as its block comes near", async ({ page }) => {
  /** @type {{ piece: string | null }[]} */
  const seen = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.pathname === "/api/storefront/stock") for (const piece of u.searchParams.getAll("piece")) seen.push({ piece });
  });
  await page.goto("/");
  const vh = page.viewportSize()?.height ?? 0;
  const [hero, rail0, rail1] = [await pieceIn(page, "door"), await pieceIn(page, "rail-0"), await pieceIn(page, "rail-1")];
  await expect.poll(() => seen.map((s) => s.piece)).toContain(hero);
  await page.waitForTimeout(400);
  expect(seen.map((s) => s.piece)).toEqual([hero]);

  // rail-0's block starts 1.65 screens down; it comes into view past 0.65
  await scrollExact(page, 0.45 * vh);
  expect(seen.map((s) => s.piece)).not.toContain(rail0);
  await scrollExact(page, 1.0 * vh);
  await expect.poll(() => seen.map((s) => s.piece)).toContain(rail0);
  expect(seen.map((s) => s.piece)).not.toContain(rail1);
});

test("images warm one block ahead, the roof three blocks ahead", async ({ page }) => {
  await page.goto("/");
  const vh = page.viewportSize()?.height ?? 0;
  await addProbes(page, ["rail-1", "roof"]);
  await scrollExact(page, 0.45 * vh); // on the door
  expect(await probe(page, "rail-1")).toBe("lazy");
  expect(await probe(page, "roof")).toBe("lazy");
  await scrollExact(page, 1.65 * vh); // on rail-0: rail-1 is next, the roof is three out
  await expect.poll(() => probe(page, "rail-1")).toBe("eager");
  await expect.poll(() => probe(page, "roof")).toBe("eager");
});

test("Save-Data: only the next block warms", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "4g" }, configurable: true });
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-save-data", "");
  const vh = page.viewportSize()?.height ?? 0;
  await addProbes(page, ["rail-1", "roof"]);
  await scrollExact(page, 0.45 * vh);
  await scrollExact(page, 1.65 * vh);
  await expect.poll(() => probe(page, "rail-1")).toBe("eager");
  await page.waitForTimeout(200);
  expect(await probe(page, "roof")).toBe("lazy");
});

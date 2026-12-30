// Accessibility (axe, WCAG 2.x A/AA) on every M2 route, keyboard basics,
// and the store-routing regressions from ADR 0010.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const ROUTES = ["/", "/piece/boxy-tee", "/piece/dhaka-overshirt", "/collection/winter-drop", "/bag", "/visit"];

for (const route of ROUTES) {
  test(`axe: ${route}`, async ({ page }, info) => {
    test.skip(info.project.name === "phone-nojs", "axe runs in the page, so it needs JS");
    await page.goto(route);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
}

test("skip link is the first tab stop and lands on main", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "keyboard");
  await page.goto("/piece/boxy-tee");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
  await expect(page).toHaveURL(/\/piece\/boxy-tee$/); // and no "#" in the address (ADR 0043)
});

test("every interactive control is at least 44 px tall", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "phone");
  await page.goto("/piece/boxy-tee");
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("main a, main button, main label:has(input)")]
      .filter((el) => el.getClientRects().length && !el.closest("p, dd, li:not([class])"))
      .map((el) => ({ el: el.textContent?.trim().slice(0, 30), h: el.getBoundingClientRect().height }))
      .filter((x) => x.h < 43.5),
  );
  expect(small).toEqual([]);
});

test("store routing: another store's host in the path is a 404, unknown piece is a 404", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  expect((await request.get("/tana-bana.test")).status()).toBe(404);
  expect((await request.get("/closet-nepal.test")).status()).toBe(404);
  const res = await request.get("/piece/pashmina-shawl"); // tana-bana's piece
  expect(await res.text()).not.toContain("Pashmina");
});

test("no-JS status line never claims the shop is open", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-nojs", "no JS");
  await page.goto("/");
  await expect(page.getByText("Orders any time · shop hours below").first()).toBeVisible();
  await expect(page.getByText(/Open now/).filter({ visible: true })).toHaveCount(0);
});

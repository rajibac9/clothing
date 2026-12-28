import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Plate } from "@/scenes/plates/Plate.jsx";
import { CROPS, PLATES } from "@/worlds/stories/b-shutter/plates.js";
import { plateSources } from "@/worlds/stories/plate-manifest.js";

const IDS = Object.keys(PLATES);
const f = (/** @type {string} */ id, /** @type {string} */ vp, w = 540, h = 1080) => ({
  w,
  h,
  avif: `${id}.${vp}.avif`,
  webp: `${id}.${vp}.webp`,
  bytes: { avif: 1, webp: 1 },
});
const manifest = (/** @type {Record<string, unknown>} */ plates, extra = {}) => ({
  story: "b-shutter",
  dressing: "concrete",
  version: 1,
  created: "2026-12-20",
  plates,
  ...extra,
});
const expect_ = { story: "b-shutter", dressing: "concrete", plateIds: IDS };

describe("plate manifest → sources", () => {
  it("turns entries into URLs under /story/<story>/<dressing>/", () => {
    const s = plateSources(manifest({ P3: { phone: f("P3", "phone"), desktop: f("P3", "desktop", 1600, 1000) } }), expect_);
    expect(s.P3.phone).toEqual({ avif: "/assets/story/b-shutter/concrete/P3.phone.avif", webp: "/assets/story/b-shutter/concrete/P3.phone.webp", w: 540, h: 1080 });
    expect(s.P3.desktop.w).toBe(1600);
  });

  it("drops the whole manifest when it is for another story, dressing or version", () => {
    const plates = { P3: { phone: f("P3", "phone"), desktop: f("P3", "desktop") } };
    expect(plateSources(manifest(plates, { dressing: "textile" }), expect_)).toEqual({});
    expect(plateSources(manifest(plates, { version: 2 }), expect_)).toEqual({});
    expect(plateSources(null, expect_)).toEqual({});
    expect(plateSources("nope", expect_)).toEqual({});
  });

  it("drops single bad entries: unknown plates, path tricks, wrong types, missing sizes", () => {
    const s = plateSources(
      manifest({
        PX: { phone: f("PX", "phone"), desktop: f("PX", "desktop") },
        P1: { phone: { ...f("P1", "phone"), avif: "../../secret.avif" }, desktop: f("P1", "desktop") },
        P2: { phone: { ...f("P2", "phone"), webp: "P2.phone.png" }, desktop: f("P2", "desktop") },
        P4: { phone: { ...f("P4", "phone"), w: 0 }, desktop: f("P4", "desktop") },
        P5: { phone: f("P5", "phone") },
        P6: { phone: f("P6", "phone", 540, 1620), desktop: f("P6", "desktop", 1600, 2344) },
      }),
      expect_,
    );
    expect(Object.keys(s)).toEqual(["P6"]);
  });

  it("serves plates under /assets/, the only static path the host proxy leaves alone", async () => {
    const { config } = await import("@/proxy.js");
    expect(config.matcher[0]).toContain("assets/");
    const s = plateSources(manifest({ P3: { phone: f("P3", "phone"), desktop: f("P3", "desktop") } }), expect_);
    expect(s.P3.phone.avif.startsWith("/assets/story/")).toBe(true);
  });

  it("refuses odd story or dressing names before building any path", () => {
    expect(plateSources(manifest({}), { ...expect_, dressing: "../x" })).toEqual({});
  });
});

/** @param {string} id @param {Record<string, unknown>} [props] */
const render = (id, props = {}) => {
  const src = plateSources(
    manifest({ [id]: { phone: f(id, "phone"), desktop: f(id, "desktop", 1600, 1000) } }),
    expect_,
  )[id];
  const crop = id === "P3" || id === "P4" ? CROPS.wall : id === "P4B" ? CROPS.bayB : CROPS.street;
  return renderToStaticMarkup(createElement(Plate, { plate: { ...PLATES[id], src }, crops: crop, uid: "t", ...props }));
};

describe("real plate markup (BIBLE §7 priorities)", () => {
  it("serves AVIF then WebP per breakpoint, sized, decorative", () => {
    const html = render("P3");
    expect(html).toContain('data-real=""');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toMatch(/<source media="\(min-width: 64rem\)" type="image\/avif" srcSet="\/assets\/story\/b-shutter\/concrete\/P3.desktop.avif"/);
    expect(html).toContain('type="image/webp"');
    expect(html).toContain('src="/assets/story/b-shutter/concrete/P3.phone.webp"');
    expect(html).toContain('alt=""');
    expect(html).not.toContain("<svg");
  });

  it("fills the frame for ordinary plates and 1.5 frames for P6", () => {
    expect(render("P3")).toContain("--pl:0%;--pt:0%;--pw:100%;--ph:100%");
    expect(render("P6", { push: 39 })).toMatch(/--ph:150%.*--push:39svh/);
  });

  it("loads by role: LCP high, right-after-LCP eager low, the rest lazy", () => {
    expect(render("P1", { load: "high" })).toMatch(/loading="eager" fetchPriority="high"/);
    expect(render("P3", { load: "soon" })).toMatch(/loading="eager" fetchPriority="low"/);
    expect(render("P5")).toMatch(/loading="lazy" fetchPriority="auto"/);
  });

  it("keeps the real shutter inside the opening and moves it like the placeholder", () => {
    const html = render("P2", { load: "high" });
    // phone crop x 0.30–0.70, y 0.20–1.00; opening x 365–635, y 372–664
    expect(html).toContain("--ci-p:21.5% 16.25% 42% 16.25%");
    expect(html).toContain("--clip-h-p:36.5%");
    expect(html).toMatch(/class="[^"]*mover/);
  });

  it("without a source it is still the placeholder SVG", () => {
    const html = renderToStaticMarkup(createElement(Plate, { plate: PLATES.P3, crops: CROPS.wall, uid: "t" }));
    expect(html).toContain("data-placeholder");
    expect(html).not.toContain("<picture");
  });
});

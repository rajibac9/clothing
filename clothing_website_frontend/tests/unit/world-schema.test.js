import { describe, expect, it } from "vitest";
import { FIXTURE_WORLDS } from "@/worlds/index.js";
import { MIN_SECRETS, validateWorld } from "@/worlds/schema.js";
import { contrastRatio } from "@/lib/contrast.js";

const base = () => structuredClone(/** @type {any} */ (FIXTURE_WORLDS["closet-nepal.test"]));

describe("fixture worlds", () => {
  it.each(Object.keys(FIXTURE_WORLDS))("%s is valid", (host) => {
    const result = validateWorld(FIXTURE_WORLDS[host]);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it.each(["b-shutter", "a-gallery", "c-rack"])("accepts the %s story (store data, ADR 0020, 0023)", (story) => {
    const w = base();
    w.story = story;
    expect(validateWorld(w).world?.story).toBe(story);
  });

  it("resolves the default dressing from the archetype", () => {
    const w = base();
    delete w.scene;
    expect(validateWorld(w).world?.scene).toEqual({ dressing: "concrete", shutterPaint: "bare" });
  });

  it("warns (does not fail) for a mall frontage and a missing shop photo", () => {
    const { warnings } = validateWorld(FIXTURE_WORLDS["tana-bana.test"]);
    expect(warnings.some((w) => w.includes('"mall"'))).toBe(true);
    expect(warnings.some((w) => w.includes("shopFrontPhoto"))).toBe(true);
  });
});

describe("a shop's logo mark (ADR 0043)", () => {
  it("is one SVG path; a shop can do without", () => {
    expect(validateWorld({ ...base(), brand: { name: "X", mark: "M2 2h60v60H2z" } }).ok).toBe(true);
    expect(validateWorld({ ...base(), brand: { name: "X" } }).ok).toBe(true);
    for (const mark of ['M0 0"/><script>', "url(#x)", "", 7, `M${"0 ".repeat(3000)}`]) expect(validateWorld({ ...base(), brand: { name: "X", mark } }).errors.join()).toContain("brand.mark");
  });
});

describe("validateWorld rejects", () => {
  /** @param {(w: any) => void} mutate */
  const errorsAfter = (mutate) => {
    const w = base();
    mutate(w);
    const r = validateWorld(w);
    expect(r.ok).toBe(false);
    expect(r.world).toBeNull();
    return r.errors.join("\n");
  };

  it("a fifth token", () => expect(errorsAfter((w) => (w.tokens.accent = "#ff0000"))).toMatch(/only four tokens/));
  it("a non-hex token", () => expect(errorsAfter((w) => (w.tokens.ink = "black"))).toMatch(/tokens.ink/));
  it("low ink contrast", () => expect(errorsAfter((w) => (w.tokens.ink = "#9a9a9a"))).toMatch(/ink on ground/));
  it("low stone contrast", () => expect(errorsAfter((w) => (w.tokens.stone = "#d0cec9"))).toMatch(/stone on ground/));
  it("a forbidden key, however deep", () => {
    expect(errorsAfter((w) => (w.locations[0].warehouse = "Balaju"))).toMatch(/forbidden key "locations\[0\].warehouse"/);
    expect(errorsAfter((w) => (w.scene.gradient = true))).toMatch(/scene.gradient/);
  });
  it("no locations", () => expect(errorsAfter((w) => (w.locations = []))).toMatch(/at least one active shop/));
  it("missing hours for a branch", () => expect(errorsAfter((w) => delete w.hours.JHM)).toMatch(/hours.JHM: missing/));
  it("an unknown frontage", () => expect(errorsAfter((w) => (w.locations[0].frontage = "tent"))).toMatch(/frontage/));
  it("an unknown story or dressing", () => {
    expect(errorsAfter((w) => (w.story = "c-atelier"))).toMatch(/story/);
    expect(errorsAfter((w) => (w.scene.dressing = "marble"))).toMatch(/dressing/);
  });
  it("a missing WhatsApp number", () => expect(errorsAfter((w) => (w.contact.whatsapp = "01-4412345"))).toMatch(/whatsapp/));
  it(`secrets enabled with fewer than ${MIN_SECRETS}`, () => {
    expect(errorsAfter((w) => (w.secrets = { enabled: true, items: [1, 2, 3] }))).toMatch(/3 defined/);
  });
  it("non-objects", () => {
    expect(validateWorld(null).ok).toBe(false);
    expect(validateWorld([]).ok).toBe(false);
  });
});

describe("contrastRatio", () => {
  it("matches WCAG reference values", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });
});

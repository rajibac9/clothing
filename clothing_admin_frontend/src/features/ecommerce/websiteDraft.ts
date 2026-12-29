import { ApiError } from "@/api/client";
import type { Day, WebsiteChoices, WebsiteSettings, Week } from "@/types/website";

export const DAYS: { key: Day; label: string }[] = [
  { key: "sun", label: "Sunday" },
  { key: "mon", label: "Monday" },
  { key: "tue", label: "Tuesday" },
  { key: "wed", label: "Wednesday" },
  { key: "thu", label: "Thursday" },
  { key: "fri", label: "Friday" },
  { key: "sat", label: "Saturday" },
];

/** Every value set, so the form has no half-empty states. */
export type WebsiteDraft = { [K in keyof WebsiteChoices]: NonNullable<WebsiteChoices[K]> | (K extends "since" | "hero_piece" ? null : never) };

export const newWeek = (): Week => Object.fromEntries(DAYS.map(({ key }) => [key, [["10:00", "19:00"]]])) as unknown as Week;

/** Good starting choices for a shop that has made none. Saved only once the owner saves. */
export function toDraft(saved: WebsiteSettings): WebsiteDraft {
  return {
    archetype: saved.archetype ?? "streetwear",
    story: saved.story ?? "c-rack",
    tokens: saved.tokens ?? { ground: "#e2e3de", ink: "#161d1a", stone: "#1f4d3d", earth: "#c8452b" },
    brand_name_ne: saved.brand_name_ne ?? "",
    since: saved.since,
    colophon: saved.colophon ?? "",
    hero_piece: saved.hero_piece,
    contact: { whatsapp: "", order_channel: "whatsapp", ...saved.contact },
    delivery: saved.delivery ?? { zones: [] },
    payments: saved.payments ?? { online: false, advance: "none" },
    policy: { return_days: 7, ...saved.policy },
    locations: saved.locations ?? {},
    hours: saved.hours ?? {},
    closures: saved.closures ?? {},
    commerce: saved.commerce ?? { warehouse_id: null },
    legal: saved.legal ?? {},
  };
}

/** What a shop needs before it can open, sent with its starting value even if the owner never touched it. */
const NEEDED = ["archetype", "story", "tokens", "policy"] as const;

/** Only what changed, so an empty box elsewhere never blocks saving this one. */
export function changesOf(draft: WebsiteDraft, saved: WebsiteSettings): Partial<WebsiteChoices> {
  const before = toDraft(saved);
  const keys = (Object.keys(draft) as (keyof WebsiteDraft)[]).filter(
    (key) => JSON.stringify(draft[key]) !== JSON.stringify(before[key]) || (saved[key] === null && (NEEDED as readonly string[]).includes(key)),
  );
  return Object.fromEntries(keys.map((key) => [key, draft[key]]));
}

export type WebsiteTab = "look" | "hours" | "delivery" | "payment" | "contact" | "products";

const TAB_OF: Record<keyof WebsiteChoices, WebsiteTab> = {
  archetype: "look", story: "look", tokens: "look", brand_name_ne: "look", colophon: "look", hero_piece: "look",
  locations: "hours", hours: "hours", closures: "hours",
  delivery: "delivery", commerce: "delivery",
  payments: "payment",
  contact: "contact", policy: "contact", since: "contact", legal: "contact",
};

/** The tab with the first mistake the server found. */
export function tabOfError(error: unknown): WebsiteTab | undefined {
  const errors = error instanceof ApiError ? error.errors : null;
  return (Object.keys(errors ?? {}) as (keyof WebsiteChoices)[]).map((key) => TAB_OF[key]).find(Boolean);
}

/** A code for a new delivery area, from its name; never one already used. */
export function zoneCode(label: string, taken: string[]): string {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 30) || "area";
  let code = base;
  for (let n = 2; taken.includes(code); n++) code = `${base}-${n}`;
  return code;
}

/** The backend's nested field errors as plain sentences: ["Whatsapp: Enter a Nepali mobile number…"]. */
export function errorLines(error: unknown): string[] {
  if (!(error instanceof ApiError)) return [];
  const walk = (node: unknown, name: string): string[] => {
    if (typeof node === "string") return [name ? `${name}: ${node}` : node];
    if (Array.isArray(node)) return node.flatMap((n) => walk(n, name));
    if (node && typeof node === "object") {
      return Object.entries(node).flatMap(([key, value]) => walk(value, key === "non_field_errors" || /^\d+$/.test(key) ? name : key[0].toUpperCase() + key.slice(1).replaceAll("_", " ")));
    }
    return [];
  };
  return walk(error.errors, "");
}

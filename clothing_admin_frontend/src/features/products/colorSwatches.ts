/**
 * Visual color swatch helper for fancy clothing color options.
 * Maps common apparel color names/codes to clean CSS backgrounds so color chips
 * look instantly recognizable across Attributes, Matrix, and Variant Generator.
 */

const COLOR_HEX_MAP: Record<string, string> = {
  black: "#111827",
  white: "#ffffff",
  red: "#dc2626",
  crimson: "#991b1b",
  burgundy: "#7f1d1d",
  wine: "#722f37",
  maroon: "#800000",
  blue: "#2563eb",
  navy: "#1e3a5f",
  "navy blue": "#1e3a5f",
  sky: "#38bdf8",
  "sky blue": "#38bdf8",
  teal: "#0d9488",
  turquoise: "#14b8a6",
  green: "#16a34a",
  emerald: "#059669",
  mint: "#6ee7b7",
  olive: "#556b2f",
  sage: "#9caf88",
  yellow: "#eab308",
  mustard: "#ca8a04",
  gold: "#d4af37",
  golden: "#d4af37",
  orange: "#f97316",
  coral: "#fb7185",
  peach: "#fdba74",
  pink: "#ec4899",
  rose: "#f43f5e",
  "baby pink": "#fbcfe8",
  magenta: "#d946ef",
  purple: "#7c3aed",
  lavender: "#c4b5fd",
  violet: "#6d28d9",
  plum: "#581c87",
  grey: "#6b7280",
  gray: "#6b7280",
  charcoal: "#374151",
  silver: "#cbd5e1",
  beige: "#d6c6a5",
  cream: "#fef3c7",
  ivory: "#fffff0",
  offwhite: "#f8fafc",
  "off white": "#f8fafc",
  khaki: "#bdb76b",
  tan: "#d2b48c",
  brown: "#78350f",
  chocolate: "#451a03",
  camel: "#c19a6b",
  rust: "#b45309",
};

export function getColorSwatchStyle(value: string): { background: string; isLight: boolean } | null {
  const key = value.trim().toLowerCase().replace(/[-_]+/g, " ");
  if (!key) return null;

  if (key === "multi" || key === "multicolor" || key === "printed" || key === "floral") {
    return {
      background: "conic-gradient(from 0deg, #ef4444, #f59e0b, #10b981, #3b82f6, #a855f7, #ef4444)",
      isLight: false,
    };
  }

  const exact = COLOR_HEX_MAP[key];
  if (exact) {
    return {
      background: exact,
      isLight: exact === "#ffffff" || exact === "#fffff0" || exact === "#f8fafc" || exact === "#fef3c7",
    };
  }

  // Fallback: check if any known color word is contained in the label (e.g. "Dark Maroon", "Pastel Pink")
  for (const [name, hex] of Object.entries(COLOR_HEX_MAP)) {
    if (key.includes(name)) {
      return {
        background: hex,
        isLight: hex === "#ffffff" || hex === "#fffff0" || hex === "#f8fafc" || hex === "#fef3c7",
      };
    }
  }

  return null;
}

export function isColorAttribute(codeOrName: string): boolean {
  const lower = codeOrName.trim().toLowerCase();
  return lower === "color" || lower === "colour" || lower.includes("color") || lower.includes("colour");
}

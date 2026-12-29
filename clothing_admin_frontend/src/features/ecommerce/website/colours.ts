import type { Colours } from "@/types/website";

/** Sets that go together and can be read, for an owner who would rather not mix four colours. */
export const PALETTES: { name: string; colours: Colours }[] = [
  { name: "Pine", colours: { ground: "#e2e3de", ink: "#161d1a", stone: "#1f4d3d", earth: "#c8452b" } },
  { name: "Paper", colours: { ground: "#f2f1ed", ink: "#17171a", stone: "#17171a", earth: "#b3261e" } },
  { name: "Indigo", colours: { ground: "#e3e6ec", ink: "#121829", stone: "#24377a", earth: "#b8492a" } },
  { name: "Rani", colours: { ground: "#f0e6e7", ink: "#2a1118", stone: "#8f1b4c", earth: "#1f6b5e" } },
  { name: "Brick", colours: { ground: "#ece3da", ink: "#26170f", stone: "#7a3319", earth: "#2c5f63" } },
  { name: "Olive", colours: { ground: "#e6e7da", ink: "#1b1e12", stone: "#475322", earth: "#b4501b" } },
];

/** What the website asks of each colour against the background; the server asks the same. */
const LEAST: { key: "ink" | "stone"; ratio: number; name: string }[] = [
  { key: "ink", ratio: 7, name: "The text" },
  { key: "stone", ratio: 3, name: "The button" },
];

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** What is hard to read in these colours, in words; empty when all is well. */
export function hardToRead(colours: Colours): string[] {
  return LEAST.filter(({ key, ratio }) => contrast(colours[key], colours.ground) < ratio).map(({ name }) => `${name} is too close to the background.`);
}

export const sameColours = (a: Colours, b: Colours) => (Object.keys(a) as (keyof Colours)[]).every((key) => a[key].toLowerCase() === b[key].toLowerCase());

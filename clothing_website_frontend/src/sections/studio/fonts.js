/**
 * The Studio's type (ADR 0021): Instrument Serif for display (with its
 * italic), Manrope for text and controls. Both SIL OFL, self-hosted by
 * next/font at build time (no runtime request to Google), loaded only by the
 * Studio page. Devanagari falls back to the system Noto faces.
 */

import { Instrument_Serif, Manrope } from "next/font/google";

export const display = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  variable: "--studio-display",
});

export const text = Manrope({
  subsets: ["latin"],
  display: "swap",
  variable: "--studio-text",
});

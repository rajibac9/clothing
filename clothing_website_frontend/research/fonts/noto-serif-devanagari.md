# Noto Serif Devanagari

- Checked on: 2026-12-21 (by engineering), google/fonts `ofl/notoserifdevanagari/METADATA.pb`:
  https://github.com/google/fonts/tree/main/ofl/notoserifdevanagari
- Designer: Google (Noto project). Added to Google Fonts 2020-11-19.
- Licence: **SIL Open Font License 1.1** (`license: "OFL"`).
- Files upstream: `NotoSerifDevanagari[wdth,wght].ttf`. Axes: wdth 62.5–100, wght 100–900. Subsets: devanagari,
  latin, latin-ext.
- Why this face: the Nepali pair for Newsreader. A serif Devanagari with even stroke contrast, so the brand's Nepali name
  under the Latin cover reads as the same voice. It is also what most Android phones in Nepal already have installed,
  so the fallback is close.
- How it is served: **not downloaded.** It is named in the gallery's font stack (`"Noto Serif Devanagari", "Kokila",
  "Devanagari Sangam MN", ui-serif, serif`), so a device that has it installed uses it, and others use their own
  Devanagari face. Reason below.
- Where: `/gallery` only.
- Devanagari rules still apply through `:lang(ne)`: no letter-spacing, no uppercase, no italics, line-height ≥ 1.7.

## Measured
Production build, 2026-12-21: the Devanagari subset at weight 400 is **86.6 KB** WOFF2. With the 22.5 KB Latin face
that is 109 KB of fonts above the fold, against a 60 KB limit, for one line of Nepali (the brand name). Subsetting to
the brand's own letters would make onboarding a store depend on a font build, so it was not done. Revisit when Nepali
body copy ships (i18n), with a text-face pair rather than this display line.
Not verified: which Devanagari face a real Android phone picks from this stack (Windows 11 used its own installed
face in the screenshots).

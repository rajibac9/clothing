# Anek (Latin and Devanagari)

- Checked on: 2026-12-27 (by engineering), google/fonts `ofl/aneklatin` and `ofl/anekdevanagari`:
  https://github.com/google/fonts/tree/main/ofl/aneklatin · upstream https://github.com/EkType/Anek
- Designer: Ek Type. Licence: **SIL Open Font License 1.1** (`OFL.txt` read: "Copyright 2021 The Anek Project Authors").
  No reserved font name is declared in the part read (its header).
- Why this face: one family drawn for Latin and Devanagari together, with a width axis, so product names can be wide
  and firm while everything else stays quiet.
- How it is served: static cuts in `public/assets/fonts/`, `@font-face` in `src/styles/fonts.css`. It is the whole site's
  type for stores whose story is `c-rack` (ADR 0023); the layout preloads the 400 and 600 cuts for those stores only.
- Why not `next/font`: its variable Latin file (weight + width) was **101 KB**, over the 60 KB above-the-fold limit.
- How they were cut: fontTools 4 (`varLib.instancer`, then `subset`, no hinting) in a throwaway virtualenv, from the
  upstream variable TTFs. Nothing was added to the project's dependencies.
- Devanagari: not shipped. The one weight cut on 2026-12-27 was 80.5 KB, too much for a few words, so Nepali text uses
  the device's own Noto Sans Devanagari / system face.

| File | Cut | Bytes | sha256 (start) | Loads |
|---|---|---|---|---|
| `anek-latin-400.woff2` | wght 400, wdth 100 | 15,772 | `436cf83c7a39` | preloaded |
| `anek-latin-600-wide.woff2` | wght 600, wdth 112.5 | 16,156 | `114c1e9735ec` | preloaded |
| `anek-latin-300.woff2` | wght 300, wdth 100 | 15,864 | `d19008a4ed8c` | only if light text is used |

Above the fold: 31.9 KB, all preloaded.

/**
 * The Gallery demo's public surface (ADR 0019; law 6). Kept apart from
 * src/scenes/index.js so scenario B's pages never bundle this island; three.js
 * itself loads later still, from GalleryEngine, as its own chunk.
 */

export { GalleryEngine } from "./GalleryEngine.jsx";
export { hangs as galleryHangs, holdMid as galleryHoldMid, phonePrint, units as galleryUnits } from "./path.js";
export { parseT0, stillFor, stillVars } from "./t0.js";

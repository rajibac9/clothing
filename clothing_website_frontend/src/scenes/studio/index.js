/**
 * The Studio design's public surface (ADR 0021; law 6). Kept apart from the
 * other engines so their pages never bundle it; three.js loads later still,
 * from StudioEngine, as its own chunk.
 */

export { StudioEngine } from "./StudioEngine.jsx";

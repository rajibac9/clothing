/**
 * The engine's public surface (law 6). UI imports scenes only from here.
 * T0 today: placeholder or baked plates, CSS scroll timelines, one small
 * client island. The 3D tiers (T1/T2) arrive behind this same surface.
 */

export { Block, Tint, Walk, walkStyles } from "./Block.jsx";
export { Engine } from "./Engine.jsx";
export { Plate } from "./plates/Plate.jsx";
/** @typedef {import("./plates/Plate.jsx").PlateLoad} PlateLoad */
export { AnchoredRect } from "./plates/AnchoredRect.jsx";
export { StationBar } from "./plates/StationBar.jsx";
export { rectInCrop } from "./plates/crop.js";
export { shadowOffsetMetres, shadowOffsetViewport } from "./engine/shadow.js";
export { pinProgress, activeIndex, shutterAt } from "./engine/progress.js";
export { getEngineState, getServerEngineState, setEngineState, subscribeEngine } from "./engine/store.js";

// Scenario A "The Gallery" demo (ADR 0019) has its own entry,
// src/scenes/gallery/index.js, so B's pages never pull its island in.

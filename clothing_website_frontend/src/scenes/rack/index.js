/**
 * The Rack's public surface (ADR 0022; law 6). Plain DOM and CSS transforms,
 * no three.js, kept apart so other pages never bundle it.
 */

export { RackEngine } from "./RackEngine.jsx";
export { HangEngine } from "./HangEngine.jsx";
export { slot } from "./path.js";
export { CENTRE, INNER, RADIUS, ridges, stand } from "../orbit/arc.js";
export { DISC, FLOOR, HOOP, seat, seatsFor, WIRES } from "../table/ring.js";

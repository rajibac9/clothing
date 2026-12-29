#!/usr/bin/env node
/**
 * The delivery areas shoppers choose from (ADR 0036): Pick & Drop's districts,
 * branches, areas and prices from the founder's export, each with the point the
 * map opens on, matched by name in OpenStreetMap. Writes the backend's list and
 * the demo shops' copy of it. Branch phone numbers are left out.
 *
 *   node scripts/places/build-areas.mjs <export.json> <districts.json> <places.csv>
 *
 * The last two are one download each from https://overpass-api.de/api/interpreter:
 *   [out:json];area["ISO3166-1"="NP"][admin_level=2]->.n;rel(area.n)["boundary"="administrative"]["admin_level"="6"];out tags center;
 *   [out:csv("name","name:en","place",::lat,::lon;false;"|")];area["ISO3166-1"="NP"][admin_level=2]->.n;node(area.n)["place"]["name"];out;
 */

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { PROVINCES } from "../../src/lib/nepal.js";

const [exported, districtsFile, placesFile] = process.argv.slice(2);
if (!placesFile) throw new Error("usage: build-areas.mjs <export.json> <districts.json> <places.csv>");
const ROOT = resolve(import.meta.dirname, "../..");
const OUT = [
  resolve(ROOT, "../clothing/backend/apps/shipping/data/pickndrop_areas.json"),
  resolve(ROOT, "src/lib/backend/fixtures/delivery-areas.json"),
];

/** Other spellings of the 77 districts → ours. @type {Record<string, string>} */
const SAME = {
  "nawalparasi east": "Nawalpur", "nawalparasi west": "Parasi", nawalparasi: "Parasi", "nawalparasi bardaghat susta east": "Nawalpur",
  "nawalparasi bardaghat susta west": "Parasi", tanahu: "Tanahun", "western rukum": "Rukum West", "eastern rukum": "Rukum East",
  "nawalparasi w": "Parasi", "rukum paschim": "Rukum West", "rukum purba": "Rukum East", kavre: "Kavrepalanchok", kapilbastu: "Kapilvastu", chitawan: "Chitwan",
  tehrathum: "Terhathum", dhanusa: "Dhanusha", "nawalparasi (bardaghat susta east)": "Nawalpur", makawanpur: "Makwanpur", sindhupalchowk: "Sindhupalchok",
};
const ours = new Map(Object.values(PROVINCES).flat().map((d) => [d.toLowerCase(), d]));
const plain = (/** @type {string} */ s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const district = (/** @type {string} */ s) => {
  const k = plain(s).replace(/ district$/, "");
  return ours.get(k) ?? SAME[k] ?? null;
};
/** Spelling is loose in Nepali names: Baneshwor, Baneswar. */
const sound = (/** @type {string} */ s) =>
  plain(s.replace(/\(.*?\)/g, " ")).replace(/\b(area|chowk|chok|tole|bazar|bazaar|marg|gaun|gaon)\b/g, " ")
    .replace(/sh/g, "s").replace(/w/g, "v").replace(/o/g, "a").replace(/ee/g, "i").replace(/(.)\1+/g, "$1").replace(/h/g, "").replace(/ /g, "");
const TITLE = /** @type {Record<string, string>} */ ({ PVC: "PVC", VDC: "VDC", KMC: "KMC" });
const title = (/** @type {string} */ s) =>
  s.trim().replace(/\s+/g, " ").replace(/[.,-]+$/, "").replace(/[A-Za-z]+/g, (w) => TITLE[w] ?? w[0].toUpperCase() + w.slice(1).toLowerCase());
const near = (/** @type {number[]} */ a, /** @type {number[]} */ b) => Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 98); // km, near 28° north
const median = (/** @type {number[]} */ n) => n.sort((a, b) => a - b)[Math.floor(n.length / 2)];
const point = (/** @type {number[]} */ p) => p.map((n) => Math.round(n * 1e4) / 1e4);

/** @type {Record<string, number[]>} */
const centre = {};
for (const e of JSON.parse(readFileSync(districtsFile, "utf8")).elements) {
  const name = [e.tags["name:en"], e.tags.name, e.tags.int_name].filter(Boolean).map(district).find(Boolean);
  if (name && e.center) centre[name] = [e.center.lat, e.center.lon];
}
/** @type {Map<string, number[][]>} */
const places = new Map();
for (const line of readFileSync(placesFile, "utf8").split("\n")) {
  const [name, english, , lat, lon] = line.split("|");
  for (const key of new Set([name, english].filter(Boolean).map(sound))) if (key.length > 2 && lat) places.set(key, [...(places.get(key) ?? []), [Number(lat), Number(lon)]]);
}

const NOT_A_PLACE = /unknown|need to call/i;
const source = JSON.parse(readFileSync(exported, "utf8")).deliveryLocations;
let found = 0;
let all = 0;
const branches = source.branches.flatMap((/** @type {any} */ b) => {
  const home = district(b.district);
  if (!home || b.branchName === "EXTRA" || b.branchName === "INDIA") return [];
  const names = /** @type {string[]} */ ([...new Map(b.coverageAreas.filter((/** @type {string} */ a) => !NOT_A_PLACE.test(a)).map((/** @type {string} */ a) => [plain(a), title(a)])).values()]);
  const inReach = (/** @type {string} */ n) => (places.get(sound(n)) ?? []).filter((p) => centre[home] && near(p, centre[home]) < 60);
  const hits = [b.branchName, ...names].flatMap(inReach);
  const at = hits.length ? [median(hits.map((p) => p[0])), median(hits.map((p) => p[1]))] : null;
  const areas = names.sort((a, z) => a.localeCompare(z)).map((n) => {
    // several places share a name: the one among this branch's others, and never far from them
    const best = at && inReach(n).sort((p, q) => near(p, at) - near(q, at))[0];
    all++;
    if (!best || near(best, at) > 8) return [n];
    found++;
    return [n, ...point(best)];
  });
  return [{ name: b.branchName, district: home, municipality: b.municipality ? title(b.municipality.replace(/MUNCIPALITY|METROPOLITIAN/g, (/** @type {string} */ w) => (w[1] === "U" ? "MUNICIPALITY" : "METROPOLITAN"))) : "", fee: b.shippingCost, at: at && point(at), areas }];
});

const districts = Object.fromEntries(
  Object.entries(PROVINCES).flatMap(([province, list]) => list.map((d) => [d, { province, at: centre[d] ? point(centre[d]) : null }])),
);
const file = {
  source: "Areas and prices: Pick & Drop Nepal, export of 2026-12-28. Points: © OpenStreetMap contributors, ODbL. Made by scripts/places/build-areas.mjs.",
  districts,
  branches,
};
// one branch a line, so a changed price is a readable diff
const text = `{\n"source": ${JSON.stringify(file.source)},\n"districts": ${JSON.stringify(districts)},\n"branches": [\n${branches.map((/** @type {unknown} */ b) => JSON.stringify(b)).join(",\n")}\n]\n}\n`;
for (const out of OUT) writeFileSync(out, text);
console.log(`${branches.length} branches, ${all} areas (${found} with a point), ${branches.filter((/** @type {any} */ b) => b.at).length} branches with a point`);
console.log("districts without a centre:", Object.keys(districts).filter((d) => !districts[d].at).join(", ") || "none");
console.log("districts nobody delivers to:", Object.keys(districts).filter((d) => !branches.some((/** @type {any} */ b) => b.district === d)).join(", ") || "none");

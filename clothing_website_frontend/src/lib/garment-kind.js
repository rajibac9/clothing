/**
 * What a piece is. The owner may say so (`Product.metadata.storefront.kind`);
 * otherwise it is read from the piece's name, then from its category's name.
 * Any store gets sensible rails with no setup; an unknown piece hangs with the
 * shirts. Footwear, bags and accessories can't hang: they stand (ADR 0030).
 */

export const SHAPES = /** @type {const} */ ([
  "tee", "polo", "shirt", "knit", "hoodie", "jacket", "trucker", "biker", "puffer", "blazer", "coat", "trousers", "shorts",
  "dress", "jumpsuit", "skirt", "kurta", "drape", "footwear", "bag", "accessory",
]);

/** @typedef {typeof SHAPES[number]} Shape */

/** What can't hang stands on the turning table instead of the rail (ADR 0030). @type {ReadonlySet<Shape>} */
const STANDING = new Set(/** @type {Shape[]} */ (["footwear", "bag", "accessory"]));

const FOOTWEAR =
  "shoes?|sneakers?|trainers?|runners?|hi(?:gh)?[- ]?tops?|cleats|boots?|booties|sandals?|slippers?|slides|heels?|pumps|stilettos?|wedges|loafers?|flats|ballerinas|clogs|mules|oxfords|derbys|derbies|brogues|moccasins?|espadrilles?|flip[- ]?flops?|chappals?|jutt?is?|mojaris?|kolhapuris?|crocs|footwear";
const BAG = "bags?|handbags?|totes?|clutch(?:es)?|purses?|backpacks?|rucksacks?|satchels?|duffels?|crossbody|pouch(?:es)?|wallets?";
const ACCESSORY = "belts?|caps?|hats?|topis?|beanies?|gloves?|mittens?|socks|watch(?:es)?|earrings?|necklaces?|bracelets?|bangles?|sunglasses|jewel(?:le)?ry|accessor(?:y|ies)";

/** First match wins, so the narrower words come first. @type {[RegExp, Shape][]} */
const RULES = [
  // the last word says what it is: a leather belt is not a biker jacket
  [new RegExp(`\\b(?:${FOOTWEAR})$`, "i"), "footwear"],
  [new RegExp(`\\b(?:${BAG})$`, "i"), "bag"],
  [new RegExp(`\\b(?:${ACCESSORY})$`, "i"), "accessory"],
  [/sari|saree|shawl|scarf|dupatta/i, "drape"],
  [/kurt[ai]|sherwani|daura|ethnic/i, "kurta"],
  [/jumpsuit|playsuit/i, "jumpsuit"],
  [/dress|gown/i, "dress"],
  [/skirt|lehenga/i, "skirt"],
  [/hoodie/i, "hoodie"],
  [/sweat|knit|sweater|jumper|cardigan/i, "knit"],
  [/overcoat|\bcoat|trench|parka/i, "coat"],
  [/\bsuit\b|blazer/i, "blazer"],
  [/overshirt|shirt|blouse/i, "shirt"],
  [/puffer|down jacket/i, "puffer"],
  [new RegExp(`leather.*\\b(?:${FOOTWEAR})\\b`, "i"), "footwear"], // "Leather sandals for men"
  [new RegExp(`leather.*\\b(?:${BAG})\\b`, "i"), "bag"],
  [new RegExp(`leather.*\\b(?:${ACCESSORY})\\b`, "i"), "accessory"],
  [/biker|leather/i, "biker"],
  [/denim jacket|trucker/i, "trucker"],
  [/jacket|bomber|track/i, "jacket"],
  [/shorts/i, "shorts"],
  [/trouser|jeans|pants|cargo|chino|jogger|legging|bottoms/i, "trousers"],
  [/polo/i, "polo"],
  [/tees?\b|\bt-?shirt|\btank\b|\btops?\b|set\b/i, "tee"],
  [new RegExp(`\\b(?:${FOOTWEAR})\\b`, "i"), "footwear"],
  [new RegExp(`\\b(?:${BAG})\\b`, "i"), "bag"],
  [new RegExp(`\\b(?:${ACCESSORY})\\b`, "i"), "accessory"],
];

/** @param {unknown} v @returns {v is Shape} */
export const isShape = (v) => SHAPES.includes(/** @type {any} */ (v));

/**
 * The kind a piece of text names, or null when it names none.
 * @param {string} text
 * @returns {Shape | null}
 */
function named(text) {
  if (/\bt-?shirt/i.test(text)) return "tee";
  return RULES.find(([re]) => re.test(text))?.[1] ?? null;
}

/**
 * @param {string} name piece name
 * @param {{ kind?: string | null, category?: string | null }} [more] the owner's own word for it, and its category's name
 * @returns {Shape}
 */
export function garmentShape(name, { kind = null, category = null } = {}) {
  if (isShape(kind)) return kind;
  // "Jackets & Blazers" is read a part at a time: the first part names the shelf
  const shelf = (category ?? "").split(/[&,/]|\band\b/i).map(named).find(Boolean);
  return named(name) ?? shelf ?? "shirt";
}

/**
 * Does it stand on the table (shoes, bags, hats…) rather than hang on the rail?
 * @param {{ name: string, kind?: string | null, category?: string | null, collection?: { name: string } | null }} piece
 */
export function stands({ name, kind = null, category = null, collection = null }) {
  return STANDING.has(garmentShape(name, { kind, category: category ?? collection?.name ?? null }));
}

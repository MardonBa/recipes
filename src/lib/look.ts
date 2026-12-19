// The scrapbook look: each recipe gets a doodle, a tint, a tape and a tilt,
// picked from its title and id so they stay put between visits.

const DOODLES = {
  drumstick: "M38 8a15 15 0 1 1-7 26l-9 9a5 5 0 1 1-7 3a5 5 0 1 1 3-7l9-9A15 15 0 0 1 38 8z",
  bowl: "M8 30h48a24 22 0 0 1-48 0zM16 30c2-9 8-12 11-8M26 30c1-11 10-14 13-7M38 30c2-8 9-10 12-4M22 56h20",
  fish: "M6 32c10-14 30-16 42 0c-12 16-32 14-42 0zM48 32l12-10v20zM20 30h1",
  loaf: "M10 32a22 16 0 0 1 44 0v20H10zM22 24l2 8M32 22v9M42 24l-2 8",
  pan: "M6 34h38a19 12 0 0 1-38 0zM44 34h14M14 30c4-4 8-4 12 0s8 4 12 0",
  taco: "M6 46a26 26 0 0 1 52 0zM14 40c4-6 8-6 12-2s8 4 12-2s8-4 10 0",
  pot: "M10 26h44v18a10 10 0 0 1-10 10H20a10 10 0 0 1-10-10zM6 26h52M24 18c0-4 4-4 4-8M36 18c0-4 4-4 4-8",
  dish: "M8 26h48v22a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6zM2 32h6M56 32h6M20 38h8M34 44h8",
};

const RULES: [RegExp, keyof typeof DOODLES][] = [
  [/soup|stew|chili|curry|broth|ramen|pho|dal/, "pot"],
  [/bread|cake|cookie|muffin|brownie|scone|bun|loaf|pie|tart|bake[ds]?\b|banana/, "loaf"],
  [/taco|burrito|quesadilla|wrap|tortilla|pita/, "taco"],
  [/salmon|fish|tuna|cod|shrimp|prawn|crab|scallop|seafood/, "fish"],
  [/chicken|wing|drumstick|turkey|duck/, "drumstick"],
  [/pasta|noodle|spaghetti|ramen|bowl|salad|rice|udon|gnocchi|risotto/, "bowl"],
  [/lasagna|casserole|gratin|feta|enchilada|traybake|roast/, "dish"],
];

const TINTS = ["#F6D3C8", "#F7E3AE", "#D6E2F3", "#EAD9EC", "#D2EAD9"];
const TAPES = [
  "repeating-linear-gradient(-45deg, rgba(236,140,140,0.75) 0 6px, rgba(255,214,206,0.75) 6px 12px)",
  "repeating-linear-gradient(90deg, rgba(140,200,170,0.75) 0 3px, rgba(205,236,218,0.75) 3px 9px)",
  "rgba(238,192,86,0.72)",
  "repeating-linear-gradient(0deg, rgba(120,160,220,0.45) 0 4px, transparent 4px 8px), repeating-linear-gradient(90deg, rgba(120,160,220,0.45) 0 4px, rgba(220,232,250,0.7) 4px 8px)",
];
const TILTS = [-2, 1.5, -0.5, 2.5, -1.5, 1, -2.5, 2];
const PAPERS = ["#EBD9A6", "#F6C9C0", "#CFE6D6", "#D6E2F3", "#F3E2B8"];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function recipeLook(id: string, title: string) {
  const h = hash(id);
  const lower = title.toLowerCase();
  const doodle = RULES.find(([re]) => re.test(lower))?.[1] ?? "pan";
  return {
    doodle: DOODLES[doodle],
    tint: TINTS[h % TINTS.length],
    tape: TAPES[(h >> 3) % TAPES.length],
    tilt: `${TILTS[(h >> 5) % TILTS.length]}deg`,
    tapeTilt: `${((h >> 8) % 11) - 5}deg`,
  };
}

export function folderLook(index: number) {
  return { paper: PAPERS[index % PAPERS.length], tilt: `${TILTS[(index + 3) % TILTS.length] / 1.6}deg` };
}

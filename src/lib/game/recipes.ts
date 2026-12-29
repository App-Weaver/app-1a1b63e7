export type ItemCategory =
  | "basics"
  | "aromatics"
  | "dough"
  | "dishes"
  | "signatures";

export interface GameItem {
  id: string;
  name: string;
  emoji: string;
  category: ItemCategory;
  description: string;
  isBase?: boolean;
  chapterHint: 1 | 2 | 3 | 4;
}

export interface Recipe {
  ingredients: [string, string];
  result: string;
  /** Short culinary clue shown by the hint engine without naming the result or full pair */
  hintClue: string;
}

export const CATEGORY_META: Record<
  ItemCategory,
  { label: string; shortLabel: string; accentClass: string }
> = {
  basics: {
    label: "Pantry Basics",
    shortLabel: "Basics",
    accentClass: "border-amber-500/40 bg-amber-950/50 text-amber-200",
  },
  aromatics: {
    label: "Sauces & Aromatics",
    shortLabel: "Sauces",
    accentClass: "border-orange-500/40 bg-orange-950/50 text-orange-200",
  },
  dough: {
    label: "Noodles & Dough",
    shortLabel: "Dough",
    accentClass: "border-yellow-500/40 bg-yellow-950/50 text-yellow-200",
  },
  dishes: {
    label: "Street Dishes",
    shortLabel: "Dishes",
    accentClass: "border-emerald-500/40 bg-emerald-950/50 text-emerald-200",
  },
  signatures: {
    label: "Signatures",
    shortLabel: "Signatures",
    accentClass: "border-rose-500/50 bg-rose-950/60 text-rose-200",
  },
};

export const ITEMS: GameItem[] = [
  // 6 Base Ingredients (owned from the start)
  {
    id: "ember",
    name: "Charcoal Ember",
    emoji: "🔥",
    category: "basics",
    description: "White-hot binchotan glow pulsing beneath the grate.",
    isBase: true,
    chapterHint: 1,
  },
  {
    id: "broth-water",
    name: "Simmering Water",
    emoji: "💧",
    category: "basics",
    description: "Rolling kettle steam ready for stocks and dough.",
    isBase: true,
    chapterHint: 1,
  },
  {
    id: "flour",
    name: "Wheat Flour",
    emoji: "🌾",
    category: "basics",
    description: "Dusty scoop of high-protein hand-pulled noodle flour.",
    isBase: true,
    chapterHint: 1,
  },
  {
    id: "soy",
    name: "Dark Soy",
    emoji: "🍶",
    category: "basics",
    description: "Aged umami gold poured from a glass counter spout.",
    isBase: true,
    chapterHint: 1,
  },
  {
    id: "scallion",
    name: "Scallion",
    emoji: "🧅",
    category: "basics",
    description: "Crisp green stalks sliced fresh at midnight.",
    isBase: true,
    chapterHint: 1,
  },
  {
    id: "garlic",
    name: "Garlic Clove",
    emoji: "🧄",
    category: "basics",
    description: "Pungent cloves smashed flat on the chopping block.",
    isBase: true,
    chapterHint: 1,
  },

  // Chapter 1: Night Market Basics
  {
    id: "steam",
    name: "Bamboo Steam",
    emoji: "💨",
    category: "basics",
    description: "Fragrant mist rising through stacked steamer baskets.",
    chapterHint: 1,
  },
  {
    id: "dough",
    name: "Silky Dough",
    emoji: "🫓",
    category: "dough",
    description: "Elastic hand-kneaded dough rested under linen cloth.",
    chapterHint: 1,
  },
  {
    id: "chili",
    name: "Smoked Chili",
    emoji: "🌶️",
    category: "aromatics",
    description: "Blistered red peppers crackling with smoky heat.",
    chapterHint: 1,
  },
  {
    id: "dashi",
    name: "Umami Stock",
    emoji: "🥣",
    category: "aromatics",
    description: "Clear amber broth humming with savory midnight depth.",
    chapterHint: 1,
  },
  {
    id: "flatbread",
    name: "Charred Flatbread",
    emoji: "🥙",
    category: "dough",
    description: "Blistered street bread seared over open charcoal.",
    chapterHint: 1,
  },
  {
    id: "caramel",
    name: "Soy Caramel",
    emoji: "🍯",
    category: "aromatics",
    description: "Sticky, smoky reduction with a mahogany sheen.",
    chapterHint: 1,
  },
  {
    id: "herb-oil",
    name: "Scallion Oil",
    emoji: "🫒",
    category: "aromatics",
    description: "Sizzling aromatic oil infused with charred greens.",
    chapterHint: 1,
  },
  {
    id: "noodles",
    name: "Hand-Pulled Noodles",
    emoji: "🍝",
    category: "dough",
    description: "Bouncy wheat ribbons slapped across the wooden counter.",
    chapterHint: 1,
  },
  {
    id: "chili-oil",
    name: "Garlic Chili Oil",
    emoji: "🫙",
    category: "aromatics",
    description: "Ruby-red crisp oil fragrant with toasted aromatics.",
    chapterHint: 1,
  },
  {
    id: "wrapper",
    name: "Dumpling Skin",
    emoji: "🥟",
    category: "dough",
    description: "Paper-thin dough rounds rolled to a delicate edge.",
    chapterHint: 1,
  },
  {
    id: "mushroom",
    name: "Shiitake Cap",
    emoji: "🍄",
    category: "basics",
    description: "Plump forest caps steeped in savory bamboo steam.",
    chapterHint: 1,
  },
  {
    id: "dumplings",
    name: "Steamed Dumplings",
    emoji: "🥟",
    category: "dishes",
    description: "Juicy pleated parcels lifted fresh from the steamer.",
    chapterHint: 1,
  },
  {
    id: "sesame-paste",
    name: "Sesame Tare",
    emoji: "🥜",
    category: "aromatics",
    description: "Velvety toasted-nut sauce with a savory kick.",
    chapterHint: 1,
  },
  {
    id: "scallion-pancake",
    name: "Scallion Pancake",
    emoji: "🥞",
    category: "dishes",
    description: "Flaky spiral layers pan-crisped until golden.",
    chapterHint: 1,
  },
  {
    id: "dan-dan",
    name: "Midnight Dan Dan",
    emoji: "🍜",
    category: "signatures",
    description: "Tingly chili noodles crowned with crispy scallions.",
    chapterHint: 1,
  },

  // Chapter 2: Skewer & Smoke Alley
  {
    id: "tare-glaze",
    name: "Tare Glaze",
    emoji: "🥫",
    category: "aromatics",
    description: "Sweet-savory yakitori glaze brushed over hot coals.",
    chapterHint: 2,
  },
  {
    id: "skewer",
    name: "Charred Skewer",
    emoji: "🍡",
    category: "dishes",
    description: "Smoky grilled bites threaded on toasted bamboo.",
    chapterHint: 2,
  },
  {
    id: "tofu",
    name: "Silken Tofu",
    emoji: "🧈",
    category: "basics",
    description: "Custard-soft curds chilled beside the prep station.",
    chapterHint: 2,
  },
  {
    id: "pork-belly",
    name: "Crispy Pork Belly",
    emoji: "🥓",
    category: "dishes",
    description: "Crackling caramelized slices seared over binchotan.",
    chapterHint: 2,
  },
  {
    id: "sweet-corn",
    name: "Street Corn",
    emoji: "🌽",
    category: "basics",
    description: "Plump golden kernels steamed sweet and tender.",
    chapterHint: 2,
  },
  {
    id: "corn-ribs",
    name: "Charred Corn Ribs",
    emoji: "🌽",
    category: "dishes",
    description: "Curled ember-kissed corn brushed with chili oil.",
    chapterHint: 2,
  },
  {
    id: "grilled-tofu",
    name: "Glazed Tofu Skewer",
    emoji: "🍢",
    category: "dishes",
    description: "Blistered tofu cubes lacquered in smoky tare.",
    chapterHint: 2,
  },
  {
    id: "yakitori-platter",
    name: "Ember Yakitori Platter",
    emoji: "🍢",
    category: "signatures",
    description: "Sizzling skewers glazed thrice over glowing charcoal.",
    chapterHint: 2,
  },

  // Chapter 3: Wok Hei & Bao Counter
  {
    id: "bao-bun",
    name: "Fluffy Bao Bun",
    emoji: "🥯",
    category: "dough",
    description: "Cloud-soft steamed pillow split for rich fillings.",
    chapterHint: 3,
  },
  {
    id: "peppercorn",
    name: "Sichuan Pepper",
    emoji: "🫘",
    category: "aromatics",
    description: "Electric citrus-numbing berries toasted in a dry wok.",
    chapterHint: 3,
  },
  {
    id: "black-pepper-sauce",
    name: "Black Pepper Sauce",
    emoji: "🫗",
    category: "aromatics",
    description: "Glossy cracked-pepper wok sauce with fiery snap.",
    chapterHint: 3,
  },
  {
    id: "wok-beef",
    name: "Wok-Seared Beef",
    emoji: "🥩",
    category: "dishes",
    description: "Velveted strips kissed by roaring high-flame wok hei.",
    chapterHint: 3,
  },
  {
    id: "pork-bao",
    name: "Gua Bao",
    emoji: "🍔",
    category: "dishes",
    description: "Folded lotus bun stuffed with melting pork belly.",
    chapterHint: 3,
  },
  {
    id: "fried-noodles",
    name: "Wok Chow Mein",
    emoji: "🥡",
    category: "dishes",
    description: "Smoky tossed noodles with crisp charred edges.",
    chapterHint: 3,
  },
  {
    id: "mapo-tofu",
    name: "Midnight Mapo",
    emoji: "🍲",
    category: "dishes",
    description: "Bubbling numbing-spicy tofu in crimson oil.",
    chapterHint: 3,
  },
  {
    id: "bao-feast",
    name: "2AM Street Bao Feast",
    emoji: "🍱",
    category: "signatures",
    description: "Steaming bao basket paired with sizzling wok beef.",
    chapterHint: 3,
  },

  // Chapter 4: Master of the Late Shift
  {
    id: "bone-broth",
    name: "Rich Tonkotsu Broth",
    emoji: "🍵",
    category: "aromatics",
    description: "Twelve-hour creamy broth simmering past 2 AM.",
    chapterHint: 4,
  },
  {
    id: "chili-crunch",
    name: "Crispy Chili Crunch",
    emoji: "🌶️",
    category: "aromatics",
    description: "Crackling jar of fried garlic, shallots, and heat.",
    chapterHint: 4,
  },
  {
    id: "golden-egg",
    name: "Ajitama Egg",
    emoji: "🥚",
    category: "basics",
    description: "Jammy soy-marinated egg with a glowing sunset yolk.",
    chapterHint: 4,
  },
  {
    id: "egg-custard",
    name: "Golden Egg Custard",
    emoji: "🍮",
    category: "dishes",
    description: "Silky night-market tart with a blistered sugar top.",
    chapterHint: 4,
  },
  {
    id: "midnight-ramen",
    name: "Midnight Ramen",
    emoji: "🍜",
    category: "dishes",
    description: "Steaming bowl of rich broth and springy noodles.",
    chapterHint: 4,
  },
  {
    id: "ramen-deluxe",
    name: "Chef's Special Ramen",
    emoji: "🍲",
    category: "dishes",
    description: "Crowned with jammy egg, rich broth, and midnight soul.",
    chapterHint: 4,
  },
  {
    id: "grand-feast",
    name: "Grand Night Market Feast",
    emoji: "🏮",
    category: "signatures",
    description: "The ultimate 3 AM tasting spread under glowing lanterns.",
    chapterHint: 4,
  },
];

export const ITEM_BY_ID: Record<string, GameItem> = Object.fromEntries(
  ITEMS.map((item) => [item.id, item]),
);

export const BASE_ITEM_IDS: string[] = ITEMS.filter((item) => item.isBase).map(
  (item) => item.id,
);

export const TOTAL_ITEMS = ITEMS.length;

export function makePairKey(a: string, b: string): string {
  return a <= b ? `${a}+${b}` : `${b}+${a}`;
}

export const RECIPES: Recipe[] = [
  // Tier 1 & Chapter 1
  {
    ingredients: ["ember", "broth-water"],
    result: "steam",
    hintClue: "Heat a liquid element over open coals to fill the steamer baskets.",
  },
  {
    ingredients: ["broth-water", "flour"],
    result: "dough",
    hintClue: "Hydrate your dry pantry starch to knead something springy.",
  },
  {
    ingredients: ["ember", "scallion"],
    result: "chili",
    hintClue: "Blister a fresh green aromatic directly over charcoal heat.",
  },
  {
    ingredients: ["broth-water", "soy"],
    result: "dashi",
    hintClue: "Dilute a salty dark sauce in hot liquid for a clear base.",
  },
  {
    ingredients: ["ember", "flour"],
    result: "flatbread",
    hintClue: "Sear raw starch straight on the hot griddle for crisp street bread.",
  },
  {
    ingredients: ["ember", "soy"],
    result: "caramel",
    hintClue: "Reduce a savory dark bottle over high heat until glossy and sticky.",
  },
  {
    ingredients: ["scallion", "soy"],
    result: "herb-oil",
    hintClue: "Steep chopped greens with dark umami sauce for an aromatic drizzle.",
  },
  {
    ingredients: ["dough", "broth-water"],
    result: "noodles",
    hintClue: "Stretch and boil your kneaded base into long midnight ribbons.",
  },
  {
    ingredients: ["chili", "herb-oil"],
    result: "chili-oil",
    hintClue: "Infuse a fragrant green oil with smoky red heat.",
  },
  {
    ingredients: ["chili", "garlic"],
    result: "chili-oil",
    hintClue: "Bloom fiery peppers with smashed cloves for a ruby condiment.",
  },
  {
    ingredients: ["dough", "flour"],
    result: "wrapper",
    hintClue: "Dust your kneaded base with extra starch and roll it paper-thin.",
  },
  {
    ingredients: ["steam", "dashi"],
    result: "mushroom",
    hintClue: "Rehydrate an earthy pantry prize using savory broth and rising mist.",
  },
  {
    ingredients: ["wrapper", "steam"],
    result: "dumplings",
    hintClue: "Cook thin dough parcels gently inside a misty bamboo basket.",
  },
  {
    ingredients: ["wrapper", "mushroom"],
    result: "dumplings",
    hintClue: "Pleat an earthy cap inside a delicate rolled skin.",
  },
  {
    ingredients: ["garlic", "soy"],
    result: "sesame-paste",
    hintClue: "Blend a pungent clove with dark umami sauce into a velvety tare.",
  },
  {
    ingredients: ["dough", "scallion"],
    result: "scallion-pancake",
    hintClue: "Roll crisp green stalks into flaky pan-fried dough layers.",
  },
  {
    ingredients: ["dough", "herb-oil"],
    result: "scallion-pancake",
    hintClue: "Brush aromatic green oil onto rolled dough for a crispy spiral.",
  },
  {
    ingredients: ["noodles", "chili-oil"],
    result: "dan-dan",
    hintClue: "Toss bouncy wheat ribbons in ruby chili oil for Chapter 1's signature bowl.",
  },

  // Chapter 2: Skewer & Smoke Alley
  {
    ingredients: ["caramel", "garlic"],
    result: "tare-glaze",
    hintClue: "Deepen a sticky mahogany reduction with pungent smashed cloves.",
  },
  {
    ingredients: ["ember", "mushroom"],
    result: "skewer",
    hintClue: "Char earthy forest caps over glowing binchotan coals.",
  },
  {
    ingredients: ["broth-water", "sesame-paste"],
    result: "tofu",
    hintClue: "Set a creamy nutty base in gentle water into trembling curds.",
  },
  {
    ingredients: ["ember", "caramel"],
    result: "pork-belly",
    hintClue: "Roast a sticky glaze over blistering charcoal until it crackles.",
  },
  {
    ingredients: ["flour", "steam"],
    result: "sweet-corn",
    hintClue: "Steam golden kernels beside the starch station until plump.",
  },
  {
    ingredients: ["sweet-corn", "chili-oil"],
    result: "corn-ribs",
    hintClue: "Brush curled golden kernels with fiery ruby oil.",
  },
  {
    ingredients: ["tofu", "tare-glaze"],
    result: "grilled-tofu",
    hintClue: "Lacquer soft white curds with sweet-savory yakitori glaze.",
  },
  {
    ingredients: ["pork-belly", "tare-glaze"],
    result: "yakitori-platter",
    hintClue: "Brush crackling charcoal cuts with smoky glaze for Chapter 2's signature.",
  },
  {
    ingredients: ["skewer", "tare-glaze"],
    result: "yakitori-platter",
    hintClue: "Finish smoky bamboo skewers with triple-brushed yakitori glaze.",
  },

  // Chapter 3: Wok Hei & Bao Counter
  {
    ingredients: ["dough", "steam"],
    result: "bao-bun",
    hintClue: "Lift kneaded dough into hot bamboo mist until pillow-soft.",
  },
  {
    ingredients: ["ember", "chili"],
    result: "peppercorn",
    hintClue: "Toast fiery spice over dry heat to awaken electric numbing aroma.",
  },
  {
    ingredients: ["peppercorn", "soy"],
    result: "black-pepper-sauce",
    hintClue: "Simmer electric toasted berries with dark umami sauce.",
  },
  {
    ingredients: ["ember", "black-pepper-sauce"],
    result: "wok-beef",
    hintClue: "Flash-sear a cracked-pepper wok sauce over roaring flame.",
  },
  {
    ingredients: ["bao-bun", "pork-belly"],
    result: "pork-bao",
    hintClue: "Tuck crackling glazed slices inside a cloud-soft steamed bun.",
  },
  {
    ingredients: ["noodles", "herb-oil"],
    result: "fried-noodles",
    hintClue: "Toss springy noodles in sizzling green aromatic oil.",
  },
  {
    ingredients: ["tofu", "peppercorn"],
    result: "mapo-tofu",
    hintClue: "Simmer silky curds with numbing toasted berries for a spicy bowl.",
  },
  {
    ingredients: ["pork-bao", "wok-beef"],
    result: "bao-feast",
    hintClue: "Plate your folded street bun alongside high-flame beef for Chapter 3's signature.",
  },

  // Chapter 4: Master of the Late Shift
  {
    ingredients: ["dashi", "pork-belly"],
    result: "bone-broth",
    hintClue: "Simmer clear umami stock with rich crispy cuts past midnight.",
  },
  {
    ingredients: ["chili-oil", "garlic"],
    result: "chili-crunch",
    hintClue: "Fry extra smashed cloves right into ruby chili oil for crunch.",
  },
  {
    ingredients: ["steam", "sesame-paste"],
    result: "golden-egg",
    hintClue: "Steam a rich velvety tare into a jammy sunset-yolk prize.",
  },
  {
    ingredients: ["golden-egg", "caramel"],
    result: "egg-custard",
    hintClue: "Bake a jammy golden ingredient with glossy sugar for a late-night sweet.",
  },
  {
    ingredients: ["bone-broth", "noodles"],
    result: "midnight-ramen",
    hintClue: "Ladle twelve-hour creamy broth over springy hand-pulled ribbons.",
  },
  {
    ingredients: ["midnight-ramen", "golden-egg"],
    result: "ramen-deluxe",
    hintClue: "Crown a steaming noodle bowl with a jammy marinated egg.",
  },
  {
    ingredients: ["ramen-deluxe", "egg-custard"],
    result: "grand-feast",
    hintClue: "Pair your ultimate noodle bowl with a blistered sweet tart for the finale.",
  },
];

// Fast O(1) lookup map: pairKey -> result item id
export const RECIPE_MAP: Record<string, string> = {};
for (const recipe of RECIPES) {
  const key = makePairKey(recipe.ingredients[0], recipe.ingredients[1]);
  if (!RECIPE_MAP[key]) {
    RECIPE_MAP[key] = recipe.result;
  }
}

export function lookupCombination(a: string, b: string): GameItem | null {
  const resultId = RECIPE_MAP[makePairKey(a, b)];
  return resultId ? (ITEM_BY_ID[resultId] ?? null) : null;
}

/** Verify at dev/test time that every item is reachable from BASE_ITEM_IDS */
export function computeReachableItems(): Set<string> {
  const owned = new Set<string>(BASE_ITEM_IDS);
  let changed = true;
  while (changed) {
    changed = false;
    for (const recipe of RECIPES) {
      const [a, b] = recipe.ingredients;
      if (owned.has(a) && owned.has(b) && !owned.has(recipe.result)) {
        owned.add(recipe.result);
        changed = true;
      }
    }
  }
  return owned;
}

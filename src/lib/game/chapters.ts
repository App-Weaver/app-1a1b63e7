import { ITEM_BY_ID } from "./recipes";

export interface ChapterGoal {
  itemId: string;
  label: string;
}

export interface Chapter {
  id: 1 | 2 | 3 | 4;
  title: string;
  subtitle: string;
  stationName: string;
  themeColor: string;
  badgeEmoji: string;
  flavorText: string;
  goals: ChapterGoal[];
  signatureDishId: string;
  unlockSummary: string;
}

export const CHAPTERS: Chapter[] = [
  {
    id: 1,
    title: "Night Market Basics",
    subtitle: "Lantern-Lit Prep Table",
    stationName: "Prep Table",
    themeColor: "#EA580C",
    badgeEmoji: "🏮",
    flavorText:
      "Fire up the charcoal stall. Master broths, silky dough, and ruby chili oil before the midnight rush hits.",
    goals: [
      { itemId: "noodles", label: "Pull fresh wheat noodles" },
      { itemId: "chili-oil", label: "Infuse garlic chili oil" },
      { itemId: "dumplings", label: "Steam bamboo dumplings" },
    ],
    signatureDishId: "dan-dan",
    unlockSummary:
      "Unlocks Chapter 2: Skewer & Smoke Alley — fire up the binchotan grill for tare glazes and charred street skewers.",
  },
  {
    id: 2,
    title: "Skewer & Smoke Alley",
    subtitle: "Glowing Binchotan Grill",
    stationName: "Binchotan Grill",
    themeColor: "#D97706",
    badgeEmoji: "🍢",
    flavorText:
      "Smoke curls down the alley. Brush sticky tare over hot coals and char crisp street bites to perfection.",
    goals: [
      { itemId: "tare-glaze", label: "Reduce smoky tare glaze" },
      { itemId: "pork-belly", label: "Crisp pork belly over coals" },
      { itemId: "corn-ribs", label: "Char chili-brushed corn ribs" },
    ],
    signatureDishId: "yakitori-platter",
    unlockSummary:
      "Unlocks Chapter 3: Wok Hei & Bao Counter — turn up the jet burner for pillowy steamed bao and blazing wok beef.",
  },
  {
    id: 3,
    title: "Wok Hei & Bao Counter",
    subtitle: "High-Flame Iron Wok",
    stationName: "Iron Wok",
    themeColor: "#DC2626",
    badgeEmoji: "🥟",
    flavorText:
      "Flames kiss the seasoned wok. Steam cloud-soft bao buns and toss electric Sichuan pepper sauces past 1 AM.",
    goals: [
      { itemId: "bao-bun", label: "Steam fluffy bao buns" },
      { itemId: "black-pepper-sauce", label: "Simmer black pepper sauce" },
      { itemId: "wok-beef", label: "Sear high-flame wok beef" },
    ],
    signatureDishId: "bao-feast",
    unlockSummary:
      "Unlocks Chapter 4: Master of the Late Shift — craft 12-hour tonkotsu broth, golden custard, and the ultimate 3 AM feast.",
  },
  {
    id: 4,
    title: "Master of the Late Shift",
    subtitle: "Secret Alley Tasting Menu",
    stationName: "Chef's Counter",
    themeColor: "#F59E0B",
    badgeEmoji: "👑",
    flavorText:
      "Only regulars know this curtain. Unite every craft from the night market into the legendary 3 AM tasting spread.",
    goals: [
      { itemId: "bone-broth", label: "Simmer rich tonkotsu broth" },
      { itemId: "chili-crunch", label: "Crisp a jar of chili crunch" },
      { itemId: "egg-custard", label: "Blister golden egg custard" },
    ],
    signatureDishId: "grand-feast",
    unlockSummary:
      "Night Market Master title earned! Keep experimenting to complete every secret recipe in the pantry.",
  },
];

export interface ChapterStatus {
  chapter: Chapter;
  unlocked: boolean;
  completed: boolean;
  goalsCompleted: number;
  goalsTotal: number;
  signatureCompleted: boolean;
  progressPercent: number;
}

export function evaluateChapters(discovered: Set<string>): ChapterStatus[] {
  const statuses: ChapterStatus[] = [];
  let prevCompleted = true;

  for (const chapter of CHAPTERS) {
    const unlocked: boolean = prevCompleted;
    const goalsCompleted = chapter.goals.filter((g) => discovered.has(g.itemId)).length;
    const signatureCompleted = discovered.has(chapter.signatureDishId);
    const totalSteps = chapter.goals.length + 1;
    const completedSteps = goalsCompleted + (signatureCompleted ? 1 : 0);
    const completed: boolean =
      unlocked && goalsCompleted === chapter.goals.length && signatureCompleted;

    statuses.push({
      chapter,
      unlocked,
      completed,
      goalsCompleted,
      goalsTotal: chapter.goals.length,
      signatureCompleted,
      progressPercent: Math.round((completedSteps / totalSteps) * 100),
    });

    prevCompleted = completed;
  }

  return statuses;
}

export function getActiveChapterStatus(statuses: ChapterStatus[]): ChapterStatus {
  const firstIncomplete = statuses.find((s) => s.unlocked && !s.completed);
  return firstIncomplete ?? statuses[statuses.length - 1];
}

export function getClosestMilestone(discovered: Set<string>): {
  title: string;
  detail: string;
  percent: number;
} {
  const statuses = evaluateChapters(discovered);
  const active = getActiveChapterStatus(statuses);
  const sigItem = ITEM_BY_ID[active.chapter.signatureDishId];

  if (active.completed) {
    const total = Object.keys(ITEM_BY_ID).length;
    const count = discovered.size;
    return {
      title: "Full Night Market Pantry",
      detail: `${count}/${total} recipes discovered`,
      percent: Math.round((count / total) * 100),
    };
  }

  if (active.goalsCompleted < active.goalsTotal) {
    return {
      title: `Chapter ${active.chapter.id}: ${active.chapter.title}`,
      detail: `${active.goalsCompleted}/${active.goalsTotal} kitchen goals + signature dish`,
      percent: active.progressPercent,
    };
  }

  return {
    title: `Signature Dish Ready`,
    detail: `Craft Chapter ${active.chapter.id}'s signature ${sigItem?.emoji ?? "🏮"} to unlock the next chapter`,
    percent: active.progressPercent,
  };
}

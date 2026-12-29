import { evaluateChapters, getActiveChapterStatus } from "./chapters";
import { CATEGORY_META, ITEM_BY_ID, RECIPES, type Recipe } from "./recipes";

export interface KitchenHint {
  /** Strictly an item the player ALREADY owns */
  anchorItemId: string;
  anchorName: string;
  anchorEmoji: string;
  /** Gentle category direction for the second owned item — never names the result or full pair */
  partnerCategoryLabel: string;
  /** Flavorful culinary nudge that never reveals the answer outright */
  nudgeText: string;
  /** Whether this moves toward the current chapter's goals */
  isChapterPriority: boolean;
  /** Count of currently craftable undiscovered pairings from owned items */
  availableCount: number;
}

/**
 * Find all recipe ancestors needed to reach a target item, so hints can prioritize
 * pairings that progress toward the active chapter's remaining goals or signature dish.
 */
function collectAncestors(targetId: string, visited = new Set<string>()): Set<string> {
  if (visited.has(targetId)) return visited;
  visited.add(targetId);
  for (const recipe of RECIPES) {
    if (recipe.result === targetId) {
      collectAncestors(recipe.ingredients[0], visited);
      collectAncestors(recipe.ingredients[1], visited);
    }
  }
  return visited;
}

/**
 * Generates an unlimited free hint using ONLY items the player already owns.
 * Guarantees:
 * - Never references any undiscovered item.
 * - Never reveals the resulting item's name.
 * - Never hands out the full pair verbatim; anchors on one owned item + culinary direction.
 */
export function generateKitchenHint(
  discoveredIds: Iterable<string>,
  cycleIndex = 0,
): KitchenHint | null {
  const owned = new Set(discoveredIds);

  // Gather unique undiscovered results craftable right now using ONLY owned items
  const craftableByResult = new Map<string, Recipe>();
  for (const recipe of RECIPES) {
    const [a, b] = recipe.ingredients;
    if (owned.has(a) && owned.has(b) && !owned.has(recipe.result)) {
      if (!craftableByResult.has(recipe.result)) {
        craftableByResult.set(recipe.result, recipe);
      }
    }
  }

  const candidates = Array.from(craftableByResult.values());
  if (candidates.length === 0) {
    return null;
  }

  // Prioritize recipes that advance the active chapter's incomplete goals or signature dish
  const chapterStatuses = evaluateChapters(owned);
  const active = getActiveChapterStatus(chapterStatuses);
  const chapterTargets = new Set<string>();

  for (const goal of active.chapter.goals) {
    if (!owned.has(goal.itemId)) {
      collectAncestors(goal.itemId, chapterTargets);
    }
  }
  if (!owned.has(active.chapter.signatureDishId)) {
    collectAncestors(active.chapter.signatureDishId, chapterTargets);
  }

  const prioritized = candidates.filter((r) => chapterTargets.has(r.result));
  const pool = prioritized.length > 0 ? prioritized : candidates;
  const chosen = pool[Math.abs(cycleIndex) % pool.length];

  const [ingA, ingB] = chosen.ingredients;
  const itemA = ITEM_BY_ID[ingA];
  const itemB = ITEM_BY_ID[ingB];
  if (!itemA || !itemB) return null;

  // Pick the more specific (non-base if possible) owned item as the anchor
  const anchor = !itemA.isBase ? itemA : itemB;
  const partner = anchor.id === itemA.id ? itemB : itemA;
  const partnerCategoryLabel = CATEGORY_META[partner.category].label;

  return {
    anchorItemId: anchor.id,
    anchorName: anchor.name,
    anchorEmoji: anchor.emoji,
    partnerCategoryLabel,
    nudgeText: chosen.hintClue,
    isChapterPriority: prioritized.length > 0,
    availableCount: candidates.length,
  };
}

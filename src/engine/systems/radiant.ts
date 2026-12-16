/**
 * Radiant gems (X5). A 5-star family gem can be pushed to Radiant by spending
 * duplicates found past 5 stars (CollectionEntry.overflow). Radiant adds +50%
 * of the gem's base income bonus to the collection sum and counts as a 6th star
 * for collection score (economy.collectionScore, so it feeds Prisms) and for
 * family mastery (economy.familyMastery). Radiant persists through Refine (the
 * collection does). The craftGem action emits gem.crafted from this system's action hook.
 */
import type { Content, GemDef, GemId, Rarity } from '@facet/content';
import { GEM_INCOME_BONUS, MAX_STARS, STAR_BONUS_FRACTION } from '@facet/content';
import { gemById, radiantCostMultOf, starCapOf } from '../economy';
import { ActionError } from '../errors';
import { ECONOMY } from '../tuning';
import type { CollectionEntry, GameState } from '../types';
import type { EngineSystem, SystemContext } from './types';

/** Duplicates past 5 stars needed to make a gem Radiant, by rarity. */
export const RADIANT_DUPES: Readonly<Record<Rarity, number>> = {
  common: 10,
  uncommon: 10,
  rare: 6,
  epic: 4,
  legendary: 2,
  mythic: 1,
};

/** Radiant adds this fraction of the gem's base (0-star) income bonus. */
export const RADIANT_BONUS_FRACTION = 0.5;

/** Extra income bonus (fraction) a gem gains when Radiant. */
export const radiantBonus = (gem: GemDef): number =>
  GEM_INCOME_BONUS[gem.rarity] * RADIANT_BONUS_FRACTION;

export type RadiantStatus =
  /** Relic, unowned, or below 5 stars. */
  | 'locked'
  /** 5 stars, collecting duplicates. */
  | 'charging'
  /** 5 stars and enough duplicates: makeRadiant will succeed. */
  | 'ready'
  | 'radiant';

export interface RadiantView {
  status: RadiantStatus;
  /** Duplicates held toward the cost (capped at cost for display). */
  have: number;
  cost: number;
}

export function radiantView(
  gem: GemDef,
  entry: CollectionEntry | undefined,
  starCap: number = MAX_STARS,
  /** Radiant Lathe: Mods.radiantCostMult (radiantCostMultOf for callers without Mods). */
  costMult = 1,
): RadiantView {
  const cost = radiantCost(gem, costMult);
  if (!entry || gem.family === null) return { status: 'locked', have: 0, cost };
  if (entry.radiant) return { status: 'radiant', have: cost, cost };
  if (entry.stars < starCap) return { status: 'locked', have: 0, cost };
  const have = Math.min(entry.overflow, cost);
  return { status: entry.overflow >= cost ? 'ready' : 'charging', have, cost };
}

/** Duplicates past the star cap a gem needs to go Radiant, after Radiant Lathe (at least 1). */
export const radiantCost = (gem: GemDef, costMult = 1): number =>
  Math.max(1, Math.round(RADIANT_DUPES[gem.rarity] * costMult));

/** Gems that makeRadiant would accept right now. */
export function radiantReadyIds(s: Readonly<GameState>, content: Content): GemId[] {
  const cap = starCapOf(s, content);
  const costMult = radiantCostMultOf(s, content);
  return content.gems
    .filter((g) => radiantView(g, s.collection[g.id], cap, costMult).status === 'ready')
    .map((g) => g.id);
}

/**
 * Sum of per-gem collection bonuses, the same sum economy.collectionMultiplier
 * raises to collectionPower.
 */
function collectionBonusSum(s: Readonly<GameState>, gems: ReadonlyMap<string, GemDef>): number {
  let bonus = 0;
  for (const [id, entry] of Object.entries(s.collection)) {
    const g = gems.get(id);
    if (g) bonus += GEM_INCOME_BONUS[g.rarity] * (1 + entry.stars * STAR_BONUS_FRACTION);
  }
  return bonus;
}

/**
 * Income multiplier from Radiant gems: the collection multiplier with Radiant
 * bonuses added to the sum, over the one without. 1 when none are Radiant.
 */
export function radiantIncomeMult(s: Readonly<GameState>, content: Content): number {
  const gems = gemById(content);
  let extra = 0;
  for (const [id, entry] of Object.entries(s.collection)) {
    if (!entry.radiant) continue;
    const g = gems.get(id);
    if (g) extra += radiantBonus(g);
  }
  if (extra === 0) return 1;
  const base = 1 + collectionBonusSum(s, gems);
  return ((base + extra) / base) ** ECONOMY.collectionPower;
}

export const radiantSystem: EngineSystem = {
  id: 'radiant',
  mods(s, content, m) {
    const mult = radiantIncomeMult(s, content);
    if (mult !== 1) m.incomeMult *= mult;
  },
  action(s, action, ctx) {
    if (action.type !== 'craftGem') return;
    // The wishlist pin is a craft target: done once crafted.
    if (s.wishlist === action.id) s.wishlist = null;
    ctx.events.emit('gem.crafted', { gemId: action.id });
  },
};

export function makeRadiant(s: GameState, id: GemId, ctx: SystemContext): void {
  const gem = gemById(ctx.content).get(id);
  if (!gem) throw new ActionError('invalid', `unknown gem ${id}`);
  if (gem.family === null) throw new ActionError('invalid', 'relics cannot be Radiant');
  const entry = s.collection[id];
  const cap = ctx.mods.starCap;
  const view = radiantView(gem, entry, cap, ctx.mods.radiantCostMult);
  if (!entry || view.status === 'locked')
    throw new ActionError('locked', `${gem.name} needs ${cap} stars`);
  if (view.status === 'radiant')
    throw new ActionError('max-level', `${gem.name} is already Radiant`);
  if (view.status !== 'ready')
    throw new ActionError(
      'insufficient-funds',
      `Needs ${view.cost} duplicates past ${cap} stars (${entry.overflow}/${view.cost})`,
    );
  s.collection[id] = { ...entry, overflow: entry.overflow - view.cost, radiant: true };
  ctx.events.emit('gem.radiant', { gemId: id });
}

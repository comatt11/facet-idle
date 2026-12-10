/**
 * Pack rolling. Pure: takes state, content, mods and an Rng, returns which
 * gems came out and why. Applying the roll to the collection lives in the store.
 */
import type { Content, Family, GemDef, PackTierDef, Rarity } from '@facet/content';
import { RARITIES } from '@facet/content';
import type { Mods } from './economy';
import { effectiveWeights, guaranteedMinRarity, keyDropChance, pityRule } from './economy';
import type { Rng } from './rng';
import { RARITY_RANK, TWIN_PRISM_EVERY } from './tuning';
import type { GameState, QueuedPack } from './types';

export interface RolledSlot {
  gem: GemDef;
  forced: boolean;
}

export interface PackRoll {
  slots: RolledSlot[];
  /** Family whose Rares bonus slot was consumed by this pack, if any. */
  bonusSlotFamily: Family | null;
  /** Whether a card of the pity rarity (or better) came out, for the counter. */
  pityHit: boolean;
  pityForced: boolean;
  keysDropped: number;
  duplicated: boolean;
}

export interface RollOptions {
  /** Debug: force this rarity onto the first slot. */
  forceRarity?: Rarity | null;
  /** The queued pack being opened (seal, family, source). Ignored until X4 applies seals. */
  queued?: QueuedPack;
}

const best = (slots: readonly RolledSlot[]): Rarity | null =>
  slots.reduce<Rarity | null>(
    (acc, s) => (acc === null || RARITY_RANK[s.gem.rarity] > RARITY_RANK[acc] ? s.gem.rarity : acc),
    null,
  );

export const bestRarity = (slots: readonly RolledSlot[]): Rarity | null => best(slots);

function pickGem(content: Content, rarity: Rarity, rng: Rng): GemDef {
  // Walk down the rarity ladder if a tier has no family gems (fixture never does).
  for (let i = RARITY_RANK[rarity]; i >= 0; i--) {
    const pool = content.gems.filter((g) => g.family !== null && g.rarity === RARITIES[i]);
    if (pool.length > 0) return pool[rng.int(pool.length)]!;
  }
  throw new Error('content has no family gems');
}

function pickRelic(content: Content, rng: Rng): GemDef | null {
  const pool = content.gems.filter((g) => g.family === null && g.relicEffect);
  return pool.length > 0 ? pool[rng.int(pool.length)]! : null;
}

function rollRarity(weights: Record<Rarity, number>, rng: Rng): Rarity {
  return RARITIES[rng.weighted(RARITIES.map((r) => weights[r]))]!;
}

export function nextTier(content: Content, tier: PackTierDef): PackTierDef | null {
  const dustTiers = content.packs.filter((p) => p.price.currency === 'dust');
  const i = dustTiers.findIndex((p) => p.id === tier.id);
  return i >= 0 && i + 1 < dustTiers.length ? dustTiers[i + 1]! : null;
}

/**
 * Roll one pack. RNG draw order is fixed: main slots, bonus slot, relic slots,
 * duplicate slots, key drop. The guaranteed and pity slots replace slot 0 and 1
 * without extra draws so a preview from a copied RNG matches the real open.
 */
export function rollPack(
  state: GameState,
  content: Content,
  mods: Mods,
  pack: PackTierDef,
  rng: Rng,
  opts: RollOptions = {},
): PackRoll {
  const weights = effectiveWeights(pack, mods);
  const slots: RolledSlot[] = [];
  const count = pack.gemsPerPack + mods.extraSlots;
  for (let i = 0; i < count; i++) {
    slots.push({ gem: pickGem(content, rollRarity(weights, rng), rng), forced: false });
  }

  // Debug override: slot 0 takes the forced rarity.
  if (opts.forceRarity && slots[0]) {
    slots[0] = { gem: pickGem(content, opts.forceRarity, rng), forced: true };
  }

  // Guaranteed minimum rarity.
  const min = guaranteedMinRarity(pack, mods, content);
  if (min && slots.length > 0) {
    const b = best(slots);
    if (!b || RARITY_RANK[b] < RARITY_RANK[min]) {
      slots[0] = { gem: pickGem(content, min, rng), forced: true };
    }
  }

  // Pity: the Nth pack without the pity rarity forces one.
  const pity = pityRule(pack, mods, content);
  let pityForced = false;
  if (pity && slots.length > 0) {
    const have = slots.some((s) => RARITY_RANK[s.gem.rarity] >= RARITY_RANK[pity.rarity]);
    if (!have && state.pity[pack.id] + 1 >= pity.packs) {
      const idx = slots.length > 1 && slots[0]!.forced ? 1 : 0;
      slots[idx] = { gem: pickGem(content, pity.rarity, rng), forced: true };
      pityForced = true;
    }
  }
  const pityHit = pity
    ? slots.some((s) => RARITY_RANK[s.gem.rarity] >= RARITY_RANK[pity.rarity])
    : false;

  // Family Rares set: +1 gem from the next tier up, once per run per family.
  let bonusSlotFamily: Family | null = null;
  const up = nextTier(content, pack);
  if (up) {
    const family = mods.bonusSlotFamilies.find((f) => !state.run.bonusSlotUsed[f]);
    if (family) {
      bonusSlotFamily = family;
      const upWeights = effectiveWeights(up, mods);
      slots.push({ gem: pickGem(content, rollRarity(upWeights, rng), rng), forced: false });
    }
  }

  // Relic slots.
  for (let i = 0; i < pack.relicSlots; i++) {
    const relic = pickRelic(content, rng);
    if (relic) slots.push({ gem: relic, forced: false });
  }

  // Twin Prism: every Nth pack is duplicated.
  let duplicated = false;
  if (mods.twinPack && (state.stats.totalPacksOpened + 1) % TWIN_PRISM_EVERY === 0) {
    duplicated = true;
    const n = slots.length;
    for (let i = 0; i < n; i++) {
      const src = slots[i]!;
      const gem =
        src.gem.family === null
          ? (pickRelic(content, rng) ?? src.gem)
          : pickGem(content, rollRarity(weights, rng), rng);
      slots.push({ gem, forced: false });
    }
  }

  // Key drop.
  let keysDropped = 0;
  const chance = keyDropChance(pack.id, mods);
  if (chance > 0 && rng.next() < chance) keysDropped = 1;

  return { slots, bonusSlotFamily, pityHit, pityForced, keysDropped, duplicated };
}

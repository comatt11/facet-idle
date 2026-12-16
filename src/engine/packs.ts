/**
 * Pack rolling. Pure: takes state, content, mods and an Rng, returns which
 * gems came out and why. Applying the roll to the collection lives in the store.
 */
import type { Content, Family, GemDef, PackTierDef, Rarity, RealmId } from '@facet/content';
import {
  BOOSTER_CAPS,
  RARITIES,
  REALM_CARD_SLOTS,
  REALM_PACK_TIER,
  isSurfaceFamily,
  realmOfFamily,
} from '@facet/content';
import type { Mods } from './economy';
import { effectiveWeights, guaranteedMinRarity, keyDropChance, pityRule } from './economy';
import type { Rng } from './rng';
import { familyInPlay } from './systems/realm';
import { ECONOMY, RARITY_RANK, REALM_TUNING, TWIN_PRISM_EVERY } from './tuning';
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
  /** The queued pack being opened. Its seal changes the contents (see SEAL_EFFECTS below). */
  queued?: QueuedPack;
}

const best = (slots: readonly RolledSlot[]): Rarity | null =>
  slots.reduce<Rarity | null>(
    (acc, s) => (acc === null || RARITY_RANK[s.gem.rarity] > RARITY_RANK[acc] ? s.gem.rarity : acc),
    null,
  );

export const bestRarity = (slots: readonly RolledSlot[]): Rarity | null => best(slots);

/**
 * Where a slot draws from: null = the six surface families (an open slot), a
 * family (Family seal, boss pack), or `{ realm }` = the attuned realm's six
 * families (the realm card slot and Elemental packs, schema 8).
 */
type Draw = Family | { realm: RealmId } | null;

const pools = new WeakMap<Content, Map<string, GemDef[]>>();

/** Gems of one rarity in a draw scope, cached per content (never filter content.gems per card). */
function poolOf(content: Content, scope: string, rarity: Rarity): readonly GemDef[] {
  let byKey = pools.get(content);
  if (!byKey) {
    byKey = new Map();
    for (const g of content.gems) {
      if (g.family === null) continue;
      const realm = realmOfFamily(g.family);
      const keys = [g.family, isSurfaceFamily(g.family) ? 'surface' : `realm:${realm}`];
      for (const k of keys) {
        const key = `${k}|${g.rarity}`;
        let list = byKey.get(key);
        if (!list) byKey.set(key, (list = []));
        list.push(g);
      }
    }
    pools.set(content, byKey);
  }
  return byKey.get(`${scope}|${rarity}`) ?? [];
}

/**
 * A family gem of `rarity` (or the next rarity down that has one), from the
 * draw scope (see Draw). Elemental Realms: only families in play (the surface
 * six plus the attuned realm's six; systems/realm.ts familyInPlay). rollPack adds
 * the realm card slot and the Elemental tier on top.
 */
function pickGem(
  state: Readonly<GameState>,
  content: Content,
  rarity: Rarity,
  rng: Rng,
  draw: Draw = null,
  newGemBoost = 0,
): GemDef {
  // An open slot draws surface families only; realm cards come from the realm
  // slot, Elemental packs and Family seals (E9: keeps realm cards off pack volume).
  let scope: string | null;
  let elemental = false;
  if (draw === null) scope = 'surface';
  else if (typeof draw === 'object') {
    scope = state.realm.current === draw.realm ? `realm:${draw.realm}` : null;
    elemental = true;
  } else {
    scope = familyInPlay(state, draw) ? draw : null;
    elemental = !isSurfaceFamily(draw);
  }
  // Realm cards lean to gems not owned yet (REALM_TUNING.newGemBias): one extra draw,
  // realm cards only. The rolled rarity's unowned gems first, else the nearest lower
  // rarity's (R9: Luck drains Common weight, so realm Commons would otherwise come last).
  // Collector's Eye boosters raise the realm draw (up to x2) and give surface cards a small one.
  const bias = elemental
    ? REALM_TUNING.newGemBias * (1 + newGemBoost)
    : BOOSTER_CAPS.surfaceNewGem * newGemBoost;
  if (scope !== null && bias > 0) {
    let fresh: GemDef[] | null = null;
    for (let i = RARITY_RANK[rarity]; i >= 0 && fresh === null; i--) {
      const f = poolOf(content, scope, RARITIES[i]!).filter((g) => !state.collection[g.id]);
      if (f.length > 0) fresh = f;
    }
    if (fresh !== null && rng.next() < bias) return fresh[rng.int(fresh.length)]!;
  }
  // Surface cards lean to gems not owned yet too (ECONOMY.newGemBias), at the rolled
  // rarity only: a pack is rarer since the volume cut, so fewer of its cards repeat.
  if (scope !== null && !elemental && ECONOMY.newGemBias > 0) {
    const fresh = poolOf(content, scope, rarity).filter((g) => !state.collection[g.id]);
    if (fresh.length > 0 && rng.next() < ECONOMY.newGemBias) return fresh[rng.int(fresh.length)]!;
  }
  // Walk down the rarity ladder if a tier has no family gems (fixture never does).
  if (scope !== null)
    for (let i = RARITY_RANK[rarity]; i >= 0; i--) {
      const pool = poolOf(content, scope, RARITIES[i]!);
      if (pool.length === 0) continue;
      return pool[rng.int(pool.length)]!;
    }
  if (draw !== null) return pickGem(state, content, rarity, rng, null, newGemBoost);
  throw new Error('content has no family gems');
}

/** Seal tuning used by rollPack. Gem counts and rarity steps, not chances (those are in content). */
export const SEAL_EFFECTS = {
  /** Heavy: extra gems. */
  heavyExtraGems: 2,
  /** Pristine: tiers whose best slot becomes Legendary; every other tier gets Epic. */
  prismaticLegendaryTiers: ['brilliant', 'royal'] as readonly string[],
} as const;

const rarityUp = (r: Rarity): Rarity =>
  RARITIES[Math.min(RARITIES.length - 1, RARITY_RANK[r] + 1)]!;

function pickRelic(content: Content, rng: Rng): GemDef | null {
  const pool = content.gems.filter((g) => g.family === null && g.relicEffect);
  return pool.length > 0 ? pool[rng.int(pool.length)]! : null;
}

function rollRarity(weights: Record<Rarity, number>, rng: Rng): Rarity {
  return RARITIES[rng.weighted(RARITIES.map((r) => weights[r]))]!;
}

export function nextTier(content: Content, tier: PackTierDef): PackTierDef | null {
  // The Elemental tier is outside the surface ladder: nothing upgrades into it.
  const dustTiers = content.packs.filter(
    (p) => p.price.currency === 'dust' && p.id !== REALM_PACK_TIER,
  );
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
  const seal = opts.queued?.seal ?? null;
  // Family seal: every family slot (main, forced, pity, bonus) comes from one family.
  const fam: Family | null = seal === 'family' ? (opts.queued?.family ?? null) : null;
  const pick = (r: Rarity) => pickGem(state, content, r, rng, fam, mods.newGemBoost);
  // Elemental Realms: while attuned, the first REALM_CARD_SLOTS main slots of every
  // pack, and every main slot of an Elemental pack, draw from the realm's six
  // families. A Family seal wins (a Bloom-sealed Seed pack stays Bloom). No extra
  // RNG draws, so a surface roll is unchanged.
  const realmFam: Draw = state.realm.current !== null ? { realm: state.realm.current } : null;
  // The realm slot fires on REALM_TUNING.realmSlotChance of packs: one extra draw, only while attuned.
  const realmSlots =
    pack.id === REALM_PACK_TIER
      ? Infinity
      : realmFam !== null &&
          REALM_TUNING.realmSlotChance < 1 &&
          rng.next() >= REALM_TUNING.realmSlotChance
        ? 0
        : REALM_CARD_SLOTS;
  const slotFam = (i: number): Draw =>
    fam ?? (realmFam !== null && i < realmSlots ? realmFam : null);
  const pickAt = (i: number, r: Rarity) =>
    pickGem(state, content, r, rng, slotFam(i), mods.newGemBoost);
  const slots: RolledSlot[] = [];
  const count =
    pack.gemsPerPack + mods.extraSlots + (seal === 'heavy' ? SEAL_EFFECTS.heavyExtraGems : 0);
  for (let i = 0; i < count; i++) {
    slots.push({ gem: pickAt(i, rollRarity(weights, rng)), forced: false });
  }

  // Debug override: slot 0 takes the forced rarity.
  if (opts.forceRarity && slots[0]) {
    slots[0] = { gem: pickAt(0, opts.forceRarity), forced: true };
  }

  // Guaranteed minimum rarity.
  const min = guaranteedMinRarity(pack, mods, content);
  if (min && slots.length > 0) {
    const b = best(slots);
    if (!b || RARITY_RANK[b] < RARITY_RANK[min]) {
      slots[0] = { gem: pickAt(0, min), forced: true };
    }
  }

  // Pity: the Nth pack without the pity rarity forces one.
  const pity = pityRule(pack, mods, content);
  let pityForced = false;
  if (pity && slots.length > 0) {
    const have = slots.some((s) => RARITY_RANK[s.gem.rarity] >= RARITY_RANK[pity.rarity]);
    if (!have && state.pity[pack.id] + 1 >= pity.packs) {
      const idx = slots.length > 1 && slots[0]!.forced ? 1 : 0;
      slots[idx] = { gem: pickAt(idx, pity.rarity), forced: true };
      pityForced = true;
    }
  }

  // Gilded: one random slot is one rarity better. Pristine: the best slot becomes
  // Legendary (Brilliant, Royal) or Epic (lower tiers) unless it is already that good.
  if (seal === 'gilded' && slots.length > 0) {
    const i = rng.int(slots.length);
    const r = slots[i]!.gem.rarity;
    const up = rarityUp(r);
    if (up !== r) slots[i] = { gem: pickAt(i, up), forced: false };
  } else if (seal === 'prismatic' && slots.length > 0) {
    const target: Rarity = SEAL_EFFECTS.prismaticLegendaryTiers.includes(pack.id)
      ? 'legendary'
      : 'epic';
    let bi = 0;
    for (let i = 1; i < slots.length; i++)
      if (RARITY_RANK[slots[i]!.gem.rarity] > RARITY_RANK[slots[bi]!.gem.rarity]) bi = i;
    if (RARITY_RANK[slots[bi]!.gem.rarity] < RARITY_RANK[target])
      slots[bi] = { gem: pickAt(bi, target), forced: false };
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
      slots.push({ gem: pick(rollRarity(upWeights, rng)), forced: false });
    }
  }

  // Relic slots.
  for (let i = 0; i < pack.relicSlots; i++) {
    const relic = pickRelic(content, rng);
    if (relic) slots.push({ gem: relic, forced: false });
  }

  // Twin Stone: every Nth pack is duplicated.
  let duplicated = false;
  if (mods.twinPack && (state.stats.totalPacksOpened + 1) % TWIN_PRISM_EVERY === 0) {
    duplicated = true;
    const n = slots.length;
    for (let i = 0; i < n; i++) {
      const src = slots[i]!;
      const gem =
        src.gem.family === null
          ? (pickRelic(content, rng) ?? src.gem)
          : pick(rollRarity(weights, rng));
      slots.push({ gem, forced: false });
    }
  }

  // Key drop.
  let keysDropped = 0;
  const chance = keyDropChance(pack.id, mods);
  if (chance > 0 && rng.next() < chance) keysDropped = 1;

  return { slots, bonusSlotFamily, pityHit, pityForced, keysDropped, duplicated };
}

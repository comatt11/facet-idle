/**
 * Lodes, depth and bosses (X1, expansion plan features 1 and 2).
 *
 * The Mine gem is a lode with HP. Turret income is its damage (a bolt's damage
 * is the Dust it yields), taps chip it, a break pays a core of Dust plus Shards
 * and the next, deeper lode drops in. Every LODE_TUNING.bossEvery-th depth is a
 * boss on a timer: arriving starts the fight; a win drops packs and moves on, a
 * miss loses nothing and the Mine farms lodes of the previous depth until
 * challengeBoss(). Offline damage breaks lodes too and stops at the next boss.
 *
 * Family layers tie the Mine to the collection: every LODE_TUNING.bossEvery
 * depths is one family's layer (layerFamily), the lode is drawn as a gem of that
 * family, damage in the layer scales with that family's mastery (masteryMult,
 * from the collection), and the boss that closes the layer drops a pack sealed
 * to the family.
 *
 * Trait and skin rolls use a stateless hash of the save's RNG words and the
 * lifetime break count, so lodes never shift pack rolls.
 */
import type {
  Content,
  Family,
  GemDef,
  LodeTraitDef,
  LodeTraitId,
  PackTier,
  RealmId,
  SealId,
} from '@facet/content';
import {
  BOSS_DROPS,
  BOSS_FIRST_CLEAR,
  LODE_TUNING,
  PACK_TIERS,
  RARITIES,
  REALM_FAMILIES,
  REALM_PACK_TIER,
  SURFACE_FAMILIES,
  isElementalFamily,
} from '@facet/content';
import type { Mods } from '../economy';
import {
  gemById,
  incomePerSecond,
  realmBoostAbsorb,
  takeSupplyPack,
  volleyActive,
} from '../economy';
import { ActionError, NotImplementedError } from '../errors';
import { ECONOMY, REALM_TUNING } from '../tuning';
import type { BossFight, GameState, LodeState, LodeView, QueuedPack } from '../types';
import { offerChoice } from './choice';
import type { EngineSystem, SystemContext } from './types';

// ---------------------------------------------------------------------------
// Pure rules
// ---------------------------------------------------------------------------

export const isBossDepth = (depth: number): boolean =>
  depth > 0 && depth % LODE_TUNING.bossEvery === 0;

/**
 * The layer cycle: the six surface families, or while attuned the realm's six
 * families (schema 8, R7: a 6-layer cycle of the realm's own families).
 */
export const layerCycle = (realm: RealmId | null = null): readonly Family[] =>
  realm === null ? SURFACE_FAMILIES : REALM_FAMILIES[realm];

/**
 * Family whose layer a depth belongs to: depths 1-10 are the first family,
 * 11-20 the second, and so on through the cycle, then around again. A boss
 * depth is the last depth of its layer. On the surface the cycle is
 * SURFACE_FAMILIES; attuned to a realm it is that realm's six families.
 */
export const layerFamily = (depth: number, realm: RealmId | null = null): Family => {
  const cycle = layerCycle(realm);
  return cycle[
    Math.floor((Math.max(1, Math.floor(depth)) - 1) / LODE_TUNING.bossEvery) % cycle.length
  ]!;
};

/** Realm lode HP multiplier while attuned: REALM_TUNING.lodeHpMult x realmBoostAbsorb; 1 on the surface. */
export const realmHpMult = (s: Readonly<GameState>): number =>
  s.realm.current === null ? 1 : REALM_TUNING.lodeHpMult * realmBoostAbsorb(s);

/**
 * Damage multiplier from the collection against a family's lodes:
 * (1 + masteryDamage x mastery) x the family's Lustre.
 */
export const masteryMult = (m: Mods, family: Family): number =>
  (1 + LODE_TUNING.masteryDamage * (m.damage.mastery[family] ?? 0)) *
  (m.damage.lustre[family] ?? 1);

/** Boss fight length: base + Mods.damage.bossTimeS (Umbra socket +, Burn -), at least REALM_TUNING.minBossDurationS. */
export const bossDurationS = (m: Mods): number =>
  Math.max(REALM_TUNING.minBossDurationS, LODE_TUNING.bossDurationS + m.damage.bossTimeS);

/** HP of a normal lode at a depth, before trait multipliers. */
export const lodeBaseHp = (depth: number): number =>
  LODE_TUNING.baseHp * LODE_TUNING.hpGrowth ** (depth - 1);

/** HP of the boss at a boss depth, before trait multipliers. */
export const bossHp = (depth: number): number => lodeBaseHp(depth) * LODE_TUNING.bossHpMult;

/** Armored from LODE_TUNING.armoredBossFrom, every armoredBossEvery depths; else Plain. */
export function bossTrait(content: Content, depth: number): LodeTraitId {
  const armored = content.lodeTraits.some((t) => t.id === 'armored');
  const from = LODE_TUNING.armoredBossFrom;
  return armored && depth >= from && (depth - from) % LODE_TUNING.armoredBossEvery === 0
    ? 'armored'
    : 'plain';
}

/** Used when content has no traits (the engine then rolls every lode Plain). */
const PLAIN: LodeTraitDef = {
  id: 'plain',
  name: 'Plain',
  description: 'A plain lode.',
  weight: 1,
  minDepth: 1,
  hpMult: 1,
  coreFraction: 0.1,
  shardMult: 1,
  nonCritDamageMult: 1,
  dropsPack: false,
};

export const traitDef = (content: Content, id: LodeTraitId): LodeTraitDef =>
  content.lodeTraits.find((t) => t.id === id) ?? (id === 'plain' ? PLAIN : { ...PLAIN, id });

/** Shards for breaking a lode at a depth with a trait. */
export const breakShards = (depth: number, trait: LodeTraitDef): number =>
  (LODE_TUNING.shardsBase + Math.floor(depth / LODE_TUNING.shardsDepthStep)) * trait.shardMult;

/**
 * Share of turret damage that lands against a trait: non-crit bolts deal
 * nonCritDamageMult, crit bolts deal full (Armored halves non-crits only).
 */
export function traitDamageMult(trait: LodeTraitDef, m: Mods): number {
  if (trait.nonCritDamageMult === 1) return 1;
  const nonCrit = 1 - m.critChance;
  const crit = m.critChance * m.critMult;
  const total = nonCrit + crit;
  const base =
    total > 0 ? (nonCrit * trait.nonCritDamageMult + crit) / total : trait.nonCritDamageMult;
  // Turret expansion: armorPierce of the damage ignores the trait (Lancer Mark III).
  const pierce = Math.min(1, Math.max(0, m.damage.armorPierce));
  return pierce + (1 - pierce) * base;
}

/**
 * Extra crit damage against lodes (Mods.damage.critBonus, Storm socket) as a
 * multiplier on turret damage: income already counts crits at critMult, so
 * this is the expected bolt with crits at critMult x (1 + critBonus) over the
 * expected bolt without. 1 when critBonus is 0.
 */
export function critBonusFactor(m: Mods): number {
  const cb = m.damage.critBonus;
  if (!(cb > 0) || !(m.critChance > 0)) return 1;
  const c = m.critChance;
  const without = 1 + c * (m.critMult - 1);
  return (1 + c * (m.critMult * (1 + cb) - 1)) / without;
}

/** 32-bit hash of a few integers (murmur3 finaliser over a running mix). */
function hash(...xs: number[]): number {
  let h = 0x811c9dc5;
  for (const x of xs) {
    h = Math.imul(h ^ (x >>> 0), 0x01000193);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12;
  }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Uniform [0, 1) for roll number `n` of salt `salt` in this save. */
const roll = (s: Readonly<GameState>, salt: number, n: number): number =>
  hash(s.rng.s[0], s.rng.s[3], s.createdAt % 0x7fffffff, s.refines, salt, n) / 0x1_0000_0000;

const SALT_TRAIT = 1;
const SALT_SKIN = 2;
const SALT_SEAL = 3;
const SALT_GEODE_SEAL = 4;
const SALT_REALM_BOSS = 5;

/**
 * Pick a trait for a lode at `depth` from a uniform draw u. `bonus` is added to
 * trait weights (Prospector, Mods.damage.traitWeightBonus).
 */
export function pickTrait(
  content: Content,
  depth: number,
  u: number,
  bonus: Readonly<Partial<Record<LodeTraitId, number>>> = {},
): LodeTraitId {
  const weight = (t: LodeTraitDef) => t.weight + (bonus[t.id] ?? 0);
  const pool = content.lodeTraits.filter((t) => t.minDepth <= depth && weight(t) > 0);
  const total = pool.reduce((a, t) => a + weight(t), 0);
  if (pool.length === 0 || !(total > 0)) return 'plain';
  let x = u * total;
  for (const t of pool) {
    x -= weight(t);
    if (x < 0) return t.id;
  }
  return pool[pool.length - 1]!.id;
}

/** Best unlocked Dust tier index (Key-bought tiers do not count). */
function bestUnlockedIndex(s: Readonly<GameState>, content: Content): number {
  let best = 0;
  for (const t of s.run.unlockedTiers) {
    const def = content.packs.find((p) => p.id === t);
    // Key tiers and the Elemental tier never count: drops (geodes, Marks, Seeds, boss caps) stay surface tiers.
    if ((def && def.price.currency !== 'dust') || t === REALM_PACK_TIER) continue;
    best = Math.max(best, PACK_TIERS.indexOf(t));
  }
  return best;
}

const dustTiers = (content: Content): PackTier[] =>
  PACK_TIERS.filter(
    (t) =>
      t !== REALM_PACK_TIER && content.packs.find((p) => p.id === t)?.price.currency !== 'keys',
  );

/** Geode drop: one tier under the best unlocked Dust tier (Rough at the bottom). */
export function geodeTier(s: Readonly<GameState>, content: Content): PackTier {
  const tiers = dustTiers(content);
  const idx = Math.max(0, bestUnlockedIndex(s, content) - 1);
  return tiers.filter((t) => PACK_TIERS.indexOf(t) <= idx).pop() ?? 'rough';
}

/** Best unlocked Dust tier (Geode packs with Mods.damage.geodeBestTier, Prospector Mark III). */
export function bestDustTier(s: Readonly<GameState>, content: Content): PackTier {
  const tiers = dustTiers(content);
  const idx = bestUnlockedIndex(s, content);
  return tiers.filter((t) => PACK_TIERS.indexOf(t) <= idx).pop() ?? 'rough';
}

/** Weighted seal pick from a uniform draw u (null when content has no seals). */
function sealFromRoll(content: Content, u: number): SealId | null {
  const seals = content.seals.filter((x) => x.weight > 0);
  const total = seals.reduce((a, x) => a + x.weight, 0);
  let x = u * total;
  for (const sd of seals) {
    x -= sd.weight;
    if (x < 0) return sd.id;
  }
  return seals.length > 0 ? seals[seals.length - 1]!.id : null;
}

/**
 * The pack a Geode lode drops: one tier under the best (or the best with
 * geodeBestTier), sealed with geodeSealed (Prospector Marks III and V).
 */
export function geodePack(s: Readonly<GameState>, content: Content, m: Mods): QueuedPack {
  const d = m.damage;
  const tier = d.geodeBestTier ? bestDustTier(s, content) : geodeTier(s, content);
  if (!d.geodeSealed) return { tier, seal: null, family: null, source: 'geode' };
  const n = s.stats.lodesBroken;
  const seal = sealFromRoll(content, roll(s, SALT_GEODE_SEAL, n * 2));
  const family =
    seal === 'family'
      ? SURFACE_FAMILIES[Math.floor(roll(s, SALT_GEODE_SEAL, n * 2 + 1) * SURFACE_FAMILIES.length)]!
      : null;
  return { tier, seal, family, source: 'geode' };
}

/**
 * Per-run boss packs for a boss depth, capped at one tier above the best unlocked.
 * A realm-layer boss pays its family pack as an Elemental pack instead.
 */
export function bossPacks(
  s: Readonly<GameState>,
  content: Content,
  depth: number,
  skipped = false,
): QueuedPack[] {
  const layer = layerFamily(depth, s.realm.current);
  let row: (typeof BOSS_DROPS)[number] | undefined;
  for (const r of BOSS_DROPS) if (depth >= r.fromDepth) row = r;
  if (!row) return [];
  const tiers = dustTiers(content);
  const cap = bestUnlockedIndex(s, content) + 1;
  const packs: QueuedPack[] = row.packs.slice(0, ECONOMY.bossPackCount).map((p, i) => {
    let tier = p.tier;
    if (PACK_TIERS.indexOf(tier) > cap)
      tier = tiers.filter((t) => PACK_TIERS.indexOf(t) <= cap).pop() ?? 'rough';
    let seal: SealId | null = null;
    if (p.seal === 'random') {
      const u = roll(s, SALT_SEAL, depth * 8 + i);
      const seals = content.seals.filter((x) => x.weight > 0);
      const total = seals.reduce((a, x) => a + x.weight, 0);
      let x = u * total;
      for (const sd of seals) {
        x -= sd.weight;
        if (x < 0) {
          seal = sd.id;
          break;
        }
      }
      if (seal === null && seals.length > 0) seal = seals[seals.length - 1]!.id;
    } else seal = p.seal;
    // A Family seal on a boss pack is always the layer's family.
    const family = seal === 'family' ? layer : null;
    return { tier, seal, family, source: 'boss' as const };
  });
  // The boss pays in its layer's family: the first unsealed pack takes a Family seal.
  // Elemental pack: REALM_TUNING.bossElementalChance of realm-boss wins, never for bosses Deep Start skips.
  const elemental =
    isElementalFamily(layer) &&
    content.packs.some((p) => p.id === REALM_PACK_TIER) &&
    !skipped &&
    roll(s, SALT_REALM_BOSS, s.stats.bossesBeaten * 8 + depth) < REALM_TUNING.bossElementalChance;
  if (isElementalFamily(layer) && !elemental) {
    // A realm boss without its Elemental pack pays plain packs: no Family seal of the realm family.
  } else if (elemental) {
    // Realm layer: the first pack (the family pack on the surface) is an Elemental pack.
    const first = packs.find((p) => p.seal === null) ?? packs[0];
    if (first) Object.assign(first, { tier: REALM_PACK_TIER, seal: null, family: null });
    else packs.push({ tier: REALM_PACK_TIER, seal: null, family: null, source: 'boss' });
  } else if (content.seals.some((x) => x.id === 'family')) {
    // One pack per boss (volume cut): it is always the layer's family pack.
    const plain = packs.find((p) => p.seal === null) ?? (packs.length === 1 ? packs[0] : undefined);
    if (plain) {
      plain.seal = 'family';
      plain.family = layer;
    }
  }
  return packs;
}

// ---------------------------------------------------------------------------
// State transitions
// ---------------------------------------------------------------------------

/** Roll the trait of a lode that enters the preview queue. */
type TraitBonus = Readonly<Partial<Record<LodeTraitId, number>>>;

const rollUpcoming = (
  s: GameState,
  content: Content,
  depth: number,
  bonus: TraitBonus = {},
): LodeTraitId =>
  pickTrait(content, depth, roll(s, SALT_TRAIT, s.stats.lodesBroken * 4 + depth), bonus);

/** Depth a lode is drawn at (farm lodes are the previous depth). */
const lodeDepth = (lode: Readonly<LodeState>): number =>
  lode.farming ? lode.depth - 1 : lode.depth;

/** Family of the layer the current lode sits in (pass the attuned realm for its 6-layer cycle). */
export const lodeFamily = (lode: Readonly<LodeState>, realm: RealmId | null = null): Family =>
  layerFamily(lodeDepth(lode), realm);

/**
 * The gem a lode is drawn as: an owned gem of its layer's family, or null (the
 * family's default look) when none is owned. A boss is the best one owned:
 * highest rarity, then most stars.
 */
function rollSkin(s: GameState, content: Content, boss = false): LodeState['skin'] {
  const family = lodeFamily(s.run.lode, s.realm.current);
  const gems = gemById(content);
  const owned: GemDef[] = [];
  for (const id of Object.keys(s.collection)) {
    const g = gems.get(id);
    if (g && g.family === family) owned.push(g);
  }
  if (owned.length === 0) return null;
  if (boss) {
    const rank = (g: GemDef) => RARITIES.indexOf(g.rarity) * 10 + (s.collection[g.id]?.stars ?? 0);
    return owned.reduce((best, g) => (rank(g) > rank(best) ? g : best)).id;
  }
  return owned[Math.floor(roll(s, SALT_SKIN, s.stats.lodesBroken) * owned.length)]!.id;
}

/**
 * Put a fresh lode in place: next trait from the preview, HP from its depth.
 * Farm lodes are Plain, leave the preview alone and pay only their core.
 */
function spawnLode(
  s: GameState,
  content: Content,
  opts: { boss: boolean; traitBonus?: TraitBonus },
): void {
  const lode = s.run.lode;
  lode.skin = rollSkin(s, content, opts.boss);
  if (lode.farming) {
    lode.trait = 'plain';
    lode.maxHp = lodeBaseHp(lode.depth - 1) * realmHpMult(s);
    lode.hp = lode.maxHp;
    return;
  }
  const depthForPreview = lode.depth + lode.upcoming.length;
  const next = lode.upcoming.shift() ?? 'plain';
  const bonus = opts.traitBonus ?? {};
  lode.upcoming.push(rollUpcoming(s, content, depthForPreview, bonus));
  while (lode.upcoming.length < LODE_TUNING.previewCount)
    lode.upcoming.push(rollUpcoming(s, content, depthForPreview + lode.upcoming.length, bonus));
  // A boss spends its preview slot but has a fixed trait.
  lode.trait = opts.boss ? bossTrait(content, lode.depth) : next;
  const base = opts.boss ? bossHp(lode.depth) : lodeBaseHp(lode.depth);
  lode.maxHp = base * traitDef(content, lode.trait).hpMult * realmHpMult(s);
  lode.hp = lode.maxHp;
}

function startFight(s: GameState, ctx: SystemContext): void {
  const lode = s.run.lode;
  lode.farming = false;
  lode.trait = bossTrait(ctx.content, lode.depth);
  // Elemental Realms: Mods.damage.bossHpMult (Freeze, Temper, Chill); 1 = unchanged.
  lode.maxHp =
    bossHp(lode.depth) *
    traitDef(ctx.content, lode.trait).hpMult *
    ctx.mods.damage.bossHpMult *
    realmHpMult(s);
  lode.hp = lode.maxHp;
  lode.skin = rollSkin(s, ctx.content, true);
  // Turret expansion: Mods.damage.bossTimeS (Umbra socket) lengthens every fight.
  // Elemental Realms: Burn makes it negative; the fight never drops under minBossDurationS.
  const durationS = bossDurationS(ctx.mods);
  const fight: BossFight = {
    timeLeftS: durationS,
    durationS,
    weakPointInS: LODE_TUNING.weakPointEveryS / 2,
    weakPointLeftS: 0,
  };
  lode.boss = fight;
  ctx.events.emit('boss.start', { depth: lode.depth, durationS: fight.durationS });
}

/**
 * Enter `depth`: records, then a normal lode, or a boss whose fight starts on
 * arrival (offline arrivals pass startFights false and farm instead).
 */
function arrive(s: GameState, ctx: SystemContext, depth: number, startFights: boolean): void {
  const lode = s.run.lode;
  lode.depth = depth;
  lode.farming = false;
  lode.boss = null;
  s.records.bestDepth = Math.max(s.records.bestDepth, depth);
  const boss = isBossDepth(depth);
  spawnLode(s, ctx.content, { boss, traitBonus: ctx.mods.damage.traitWeightBonus });
  if (boss) {
    if (startFights) startFight(s, ctx);
    else startFarming(s, ctx.content);
  }
}

/** Switch a boss depth to farming: a normal lode of the previous depth. */
function startFarming(s: GameState, content: Content): void {
  const lode = s.run.lode;
  lode.boss = null;
  lode.farming = true;
  spawnLode(s, content, { boss: false });
}

/**
 * Dust a broken lode's core pays: coreFraction of its HP, divided by the Phase 2
 * damage mods on it (Y7). Emplacements break lodes faster, but a core is still
 * worth the same seconds of turret Dust; without this, ring damage turns into
 * Dust income and the damage -> depth -> Dust loop runs away. Mods.damage.coreDustMult
 * (Smelter, Gold Rush) is a deliberate Dust multiplier on top (Dallas, 2026-12-11).
 */
export function coreDust(
  lode: Readonly<LodeState>,
  trait: LodeTraitDef,
  m: Mods,
  volley = false,
): number {
  return (
    ((lode.maxHp * trait.coreFraction) / Math.max(1, damageModsFactor(lode, m, volley))) *
    m.damage.coreDustMult
  );
}

interface BreakPayout {
  dust: number;
  shards: number;
  packs: QueuedPack[];
}

/**
 * Pay a broken normal or farm lode. Does not move depth. A farm lode pays its
 * core only: income keeps flowing while a boss waits, but farming earns no
 * Shards or packs, so skipping a boss never beats fighting it.
 */
function payBreak(
  s: GameState,
  ctx: SystemContext,
  emit: boolean,
  coreDiv = 1,
  overkill = 0,
): BreakPayout {
  const lode = s.run.lode;
  const trait = traitDef(ctx.content, lode.trait);
  const depth = lodeDepth(lode);
  const dust = coreDust(lode, trait, ctx.mods, volleyActive(s, ctx.mods)) / Math.max(1, coreDiv);
  const shards = lode.farming ? 0 : breakShards(depth, trait) * ctx.mods.damage.shardMult;
  // A Geode's pack comes out of the pack supply: no pack ready, no drop.
  const packs: QueuedPack[] =
    trait.dropsPack && !lode.farming && takeSupplyPack(s)
      ? [geodePack(s, ctx.content, ctx.mods)]
      : [];
  ctx.addDust(s, dust);
  if (shards > 0) ctx.addShards(s, shards);
  s.stats.lodesBroken += 1;
  const realmLayer = isElementalFamily(lodeFamily(lode, s.realm.current));
  if (realmLayer) s.stats.realmLodesBroken += 1;
  if (emit) {
    ctx.events.emit('lode.break', { depth, trait: lode.trait, boss: false, dust, shards, packs });
    ctx.grantPacks(s, packs);
    ctx.lodeBroken?.(s, {
      depth,
      trait: lode.trait,
      boss: false,
      farming: lode.farming,
      realmLayer,
      overkill,
    });
  }
  return { dust, shards, packs };
}

/** Break the current lode (normal or farm) and bring in the next one. */
function breakLode(
  s: GameState,
  ctx: SystemContext,
  online = true,
  coreDiv = 1,
  overkill = 0,
): BreakPayout {
  const out = payBreak(s, ctx, online, coreDiv, overkill);
  const lode = s.run.lode;
  if (lode.farming) spawnLode(s, ctx.content, { boss: false });
  else arrive(s, ctx, lode.depth + 1, online);
  chipNext(s, ctx);
  return out;
}

/**
 * Mods.damage.nextLodeChip (Mortar Mark V): the lode that just arrived starts
 * missing that share of its HP. Never a boss in a fight.
 */
function chipNext(s: GameState, ctx: SystemContext): void {
  const chip = Math.min(1, Math.max(0, ctx.mods.damage.nextLodeChip));
  const lode = s.run.lode;
  if (!(chip > 0) || lode.boss) return;
  lode.hp = lode.maxHp * (1 - chip);
}

function winBoss(s: GameState, ctx: SystemContext, overkill = 0): void {
  const lode = s.run.lode;
  const depth = lode.depth;
  const trait = traitDef(ctx.content, lode.trait);
  const dust = coreDust(lode, trait, ctx.mods, volleyActive(s, ctx.mods));
  const shards = breakShards(depth, trait) * ctx.mods.damage.shardMult;
  const firstClear = !s.records.bossDepths.includes(depth);
  // A boss beaten for the first time always pays its pack. A repeat win pays it
  // out of the pack supply (an Elemental pack is never held back).
  const packs = bossPacks(s, ctx.content, depth).filter(
    (p) => firstClear || p.tier === REALM_PACK_TIER || takeSupplyPack(s),
  );
  ctx.addDust(s, dust);
  ctx.addShards(s, shards);
  s.stats.lodesBroken += 1;
  s.stats.bossesBeaten += 1;
  const realmLayer = isElementalFamily(layerFamily(depth, s.realm.current));
  if (realmLayer) s.stats.realmLodesBroken += 1;
  // The first realm-layer boss win unlocks that realm's Elemental tier for good (economy.ts tiersMeetingUnlock).
  const cur = s.realm.current;
  if (realmLayer && cur !== null && !s.realm.bossWins.includes(cur))
    s.realm = { ...s.realm, bossWins: [...s.realm.bossWins, cur] };
  lode.bossesCleared += 1;
  lode.boss = null;
  ctx.events.emit('lode.break', { depth, trait: lode.trait, boss: true, dust, shards, packs });
  ctx.grantPacks(s, packs);
  if (firstClear) {
    s.records.bossDepths = [...s.records.bossDepths, depth].sort((a, b) => a - b);
    if ((BOSS_FIRST_CLEAR.keyDepths as readonly number[]).includes(depth)) {
      s.currencies.keys += 1;
      ctx.events.emit('key.dropped', { amount: 1 });
    }
    if ((BOSS_FIRST_CLEAR.choiceDepths as readonly number[]).includes(depth)) {
      try {
        offerChoice(s, 'boss', ctx);
      } catch (e) {
        // Jeweler's Choice lands with X4; until then the offer is skipped.
        if (!(e instanceof NotImplementedError)) throw e;
      }
    }
  }
  ctx.events.emit('boss.win', { depth, packs, firstClear });
  ctx.lodeBroken?.(s, {
    depth,
    trait: lode.trait,
    boss: true,
    farming: false,
    realmLayer,
    overkill,
  });
  arrive(s, ctx, depth + 1, true);
  chipNext(s, ctx);
}

function failBoss(s: GameState, ctx: SystemContext): void {
  const depth = s.run.lode.depth;
  startFarming(s, ctx.content);
  ctx.events.emit('boss.fail', {
    depth,
    readyInS: bossReadyInS(s, ctx.content, ctx.mods),
  });
}

const crackStageOf = (hp: number, maxHp: number): number => {
  const f = maxHp > 0 ? hp / maxHp : 0;
  return f <= 0.25 ? 3 : f <= 0.5 ? 2 : f <= 0.75 ? 1 : 0;
};

/**
 * Deal damage to the current lode; break or win on 0 HP. Damage past 0 HP is
 * lost unless Mods.damage.overkillCarry (Mortar): then it carries into the
 * next lodes, scaled by each lode's trait, up to LODE_TUNING.offlineMaxBreaks.
 */
function damage(s: GameState, amount: number, ctx: SystemContext): void {
  damageLode(s, amount, ctx);
}

/**
 * Deal `amount` damage (already multiplied by the lode's factor, as lodeDps is)
 * to the current lode, with breaks, boss wins and overkill carry. Exported for
 * the realm rules (E3: Burn, Erosion).
 */
export function damageLode(s: GameState, amount: number, ctx: SystemContext): void {
  if (!(amount > 0)) return;
  for (let breaks = 0; amount > 0 && breaks < LODE_TUNING.offlineMaxBreaks; breaks++) {
    const lode = s.run.lode;
    // A boss shown but not yet fought (older saves, fixtures): the fight starts now.
    if (isBossDepth(lode.depth) && !lode.farming && lode.boss === null) startFight(s, ctx);
    const before = crackStageOf(lode.hp, lode.maxHp);
    const from = currentDamageFactor(s, ctx.content, ctx.mods);
    const over = amount - lode.hp;
    lode.hp = Math.max(0, lode.hp - amount);
    const after = crackStageOf(lode.hp, lode.maxHp);
    if (lode.hp > 0) {
      if (after > before) ctx.events.emit('lode.crack', { depth: lode.depth, stage: after });
      return;
    }
    if (lode.boss) winBoss(s, ctx, Math.max(0, over));
    else breakLode(s, ctx, true, 1, Math.max(0, over));
    if (!ctx.mods.damage.overkillCarry || !(from > 0)) return;
    // Carry the raw overkill: undo this lode's factor, apply the next one's.
    amount = (over / from) * currentDamageFactor(s, ctx.content, ctx.mods);
  }
}

/**
 * Damage multiplier on the current lode (Mods.damage): all lodes, the mastery
 * of the layer's family, the boss bonus during a fight, the low-HP bonus at or
 * under lowHpBelow; turret expansion: the crit bonus and, while a Volley fires
 * (`volley`), volleyMult. Core Dust divides by this (coreDust), so none of it
 * turns into Dust income.
 */
export function damageModsFactor(lode: Readonly<LodeState>, m: Mods, volley = false): number {
  const d = m.damage;
  let f = d.mult * masteryMult(m, lodeFamily(lode, m.realm.current));
  if (lode.boss) f *= d.bossMult;
  if (d.lowHpBelow > 0 && lode.maxHp > 0 && lode.hp / lode.maxHp <= d.lowHpBelow) f *= d.lowHpMult;
  f *= critBonusFactor(m);
  if (volley) f *= d.volleyMult;
  return f;
}

/** Trait and damage-mod multiplier on the current lode. */
function currentDamageFactor(s: Readonly<GameState>, content: Content, m: Mods): number {
  const lode = s.run.lode;
  // Elemental Realms (Erosion): past armorShedS into a fight the boss's trait no longer counts.
  const fight = lode.boss;
  const shed =
    fight !== null &&
    m.damage.armorShedS > 0 &&
    fight.durationS - fight.timeLeftS >= m.damage.armorShedS;
  return (
    (shed ? 1 : traitDamageMult(traitDef(content, lode.trait), m)) *
    damageModsFactor(lode, m, volleyActive(s, m))
  );
}

/** Damage per second against the current lode (trait and Phase 2 damage mods applied). */
export function lodeDps(s: Readonly<GameState>, content: Content, m: Mods): number {
  return incomePerSecond(s, content, m) * currentDamageFactor(s, content, m);
}

/**
 * Estimated seconds until idle damage wins a fresh fight: the Dust still to bank
 * at today's income to cover the shortfall. 0 when a fight is winnable now.
 */
export function bossReadyInS(s: Readonly<GameState>, content: Content, m: Mods): number {
  const lode = s.run.lode;
  if (!isBossDepth(lode.depth)) return 0;
  const income = incomePerSecond(s, content, m);
  const trait = bossTrait(content, lode.depth);
  const dps =
    income *
    traitDamageMult(traitDef(content, trait), m) *
    m.damage.mult *
    m.damage.bossMult *
    critBonusFactor(m) *
    masteryMult(m, layerFamily(lode.depth, s.realm.current));
  if (!(dps > 0)) return Infinity;
  const need =
    bossHp(lode.depth) * traitDef(content, trait).hpMult * m.damage.bossHpMult * realmHpMult(s);
  const deal = dps * bossDurationS(m);
  return deal >= need ? 0 : (need - deal) / dps;
}

// ---------------------------------------------------------------------------
// System
// ---------------------------------------------------------------------------

export const lodeSystem: EngineSystem = {
  id: 'lode',

  tick(s, dtS, ctx) {
    const lode = s.run.lode;
    const fight = lode.boss;
    if (fight) {
      if (fight.weakPointLeftS > 0) fight.weakPointLeftS = Math.max(0, fight.weakPointLeftS - dtS);
      fight.weakPointInS -= dtS;
      if (fight.weakPointInS <= 0) {
        fight.weakPointLeftS = LODE_TUNING.weakPointWindowS;
        fight.weakPointInS += LODE_TUNING.weakPointEveryS;
      }
    }
    damage(s, lodeDps(s, ctx.content, ctx.mods) * dtS, ctx);
    // Elemental Realms (Erosion): the lode loses erosionPerS of its max HP per second.
    const erosion = ctx.mods.damage.erosionPerS;
    if (erosion > 0) damage(s, s.run.lode.maxHp * erosion * dtS, ctx);
    // Timer runs out after this tick's damage: a last-second kill still wins.
    const still = s.run.lode.boss;
    if (still) {
      // Elemental Realms (Freeze): a weak-point tap paused the timer for pausedS.
      const paused = Math.min(dtS, Math.max(0, still.pausedS ?? 0));
      if (paused > 0) still.pausedS = (still.pausedS ?? 0) - paused;
      still.timeLeftS -= dtS - paused;
      if (still.timeLeftS <= 0) failBoss(s, ctx);
    }
  },

  refine(s, ctx) {
    // s.run.lode is a fresh depth-1 lode with Plain previews: roll real ones.
    const lode = s.run.lode;
    lode.upcoming = lode.upcoming.map((_, i) =>
      rollUpcoming(s, ctx.content, 2 + i, ctx.mods.damage.traitWeightBonus),
    );
    lode.skin = rollSkin(s, ctx.content);
  },

  action(s, a, ctx) {
    if (a.type === 'tap') {
      const lode = s.run.lode;
      const fight = lode.boss;
      const dps = lodeDps(s, ctx.content, ctx.mods);
      // A tap's damage is the larger of its Dust and tapDamageS of turret damage;
      // a weak-point tap is worth weakPointDamageS / tapDamageS of that.
      let dmg = Math.max(a.dust, dps * LODE_TUNING.tapDamageS);
      if (a.weak && fight && fight.weakPointLeftS > 0) {
        fight.weakPointLeftS = 0;
        dmg *= LODE_TUNING.weakPointDamageS / LODE_TUNING.tapDamageS;
        // Elemental Realms (Freeze): the tap pauses the boss timer.
        const pause = ctx.mods.damage.weakTapPauseS;
        if (pause > 0) fight.pausedS = Math.max(fight.pausedS ?? 0, pause);
      }
      // Turret expansion: Mods.damage.tapMult (Ember socket).
      damage(s, dmg * ctx.mods.damage.tapMult, ctx);
    } else if (a.type === 'collectOffline') {
      a.result.lodesBroken += offlineBreaks(s, a.result.dust, ctx);
    }
  },
};

/**
 * Spend offline damage on lodes. Overkill carries (it is one lump of damage).
 * Depth stops at the next boss; the rest farms lodes of the previous depth.
 * Returns lodes broken. No per-break events; Geode packs are granted once.
 */
function offlineBreaks(s: GameState, pool: number, ctx: SystemContext): number {
  const lode = s.run.lode;
  // A fight never survives being away: it ends as a miss, nothing lost.
  if (lode.boss || (isBossDepth(lode.depth) && !lode.farming)) startFarming(s, ctx.content);
  let broken = 0;
  const packs: QueuedPack[] = [];
  const mult = traitDamageMult;
  // Turret expansion: Mods.damage.offlineMult (Tide socket) scales the pool; the
  // cores it breaks are divided by it, so it adds depth and drops, not Dust.
  const offline = Math.max(1, ctx.mods.damage.offlineMult);
  pool *= offline;
  while (pool > 0 && broken < LODE_TUNING.offlineMaxBreaks) {
    const eff =
      mult(traitDef(ctx.content, s.run.lode.trait), ctx.mods) *
      ctx.mods.damage.mult *
      masteryMult(ctx.mods, lodeFamily(s.run.lode, s.realm.current));
    const need = s.run.lode.hp / eff;
    if (pool < need) {
      s.run.lode.hp -= pool * eff;
      break;
    }
    pool -= need;
    packs.push(...breakLode(s, ctx, false, offline).packs);
    broken++;
  }
  ctx.grantPacks(s, packs);
  return broken;
}

/** Start the boss fight at a boss depth (retry after a miss). */
export function challengeBoss(s: GameState, ctx: SystemContext): void {
  const lode = s.run.lode;
  if (!isBossDepth(lode.depth)) throw new ActionError('not-available', 'no boss at this depth');
  if (lode.boss) throw new ActionError('not-available', 'boss fight already running');
  startFight(s, ctx);
}

// ---------------------------------------------------------------------------
// View
// ---------------------------------------------------------------------------

export function lodeView(s: GameState, content: Content, m: Mods): LodeView {
  const lode = s.run.lode;
  const dps = lodeDps(s, content, m);
  const hpFraction = lode.maxHp > 0 ? Math.min(1, Math.max(0, lode.hp / lode.maxHp)) : 0;
  const boss = isBossDepth(lode.depth);
  const readyInS = boss ? bossReadyInS(s, content, m) : 0;
  const family = lodeFamily(lode, s.realm.current);
  return {
    depth: lode.depth,
    family,
    realmLayer: isElementalFamily(family),
    mastery: m.damage.mastery[family] ?? 0,
    masteryMult: masteryMult(m, family),
    hpFraction,
    crackStage: crackStageOf(lode.hp, lode.maxHp),
    damagePerSecond: dps,
    secondsToBreak: dps > 0 ? lode.hp / dps : Infinity,
    isBossDepth: boss,
    boss: boss
      ? {
          fighting: lode.boss !== null,
          timeLeftS: lode.boss?.timeLeftS ?? 0,
          projectedWin: readyInS === 0,
          readyInS,
        }
      : null,
  };
}

// ---------------------------------------------------------------------------
// Deep Start (Phase 2, Y4)
// ---------------------------------------------------------------------------

export interface DeepStartPayout {
  /** Depth the run now starts at (1 = nothing skipped). */
  depth: number;
  shards: number;
  packs: QueuedPack[];
}

/**
 * Deep Start depth for a share of the depth record: floor(record x share), one
 * less when that lands on a boss (a fresh run would only miss it). 1 = no skip.
 */
export function deepStartDepth(bestDepth: number, share: number): number {
  let d = Math.floor(bestDepth * share);
  if (isBossDepth(d)) d -= 1;
  return Math.max(1, d);
}

/**
 * Move a fresh run (depth 1) down to `target`. Every skipped lode pays its
 * Shards at its depth (Plain, bosses at their fixed trait); every skipped boss
 * also pays its per-run packs (source 'deepStart', capped like a real win).
 * No Dust, no first-clear Keys or choices, no lifetime break counters.
 */
export function deepStart(s: GameState, ctx: SystemContext, target: number): DeepStartPayout {
  const lode = s.run.lode;
  const depth = Math.floor(target);
  if (!(depth > lode.depth) || isBossDepth(depth))
    return { depth: lode.depth, shards: 0, packs: [] };
  const plain = traitDef(ctx.content, 'plain');
  let shards = 0;
  const packs: QueuedPack[] = [];
  for (let d = lode.depth; d < depth; d++) {
    if (isBossDepth(d)) {
      shards += breakShards(d, traitDef(ctx.content, bossTrait(ctx.content, d)));
      if (ECONOMY.deepStartPacks)
        for (const p of bossPacks(s, ctx.content, d, true))
          packs.push({ ...p, source: 'deepStart' });
      lode.bossesCleared += 1;
    } else shards += breakShards(d, plain);
  }
  shards *= ctx.mods.damage.shardMult;
  // Fresh previews from the target depth, then arrive (the first one is its trait).
  const bonus = ctx.mods.damage.traitWeightBonus;
  lode.upcoming = Array.from({ length: LODE_TUNING.previewCount }, (_, i) =>
    rollUpcoming(s, ctx.content, depth + i, bonus),
  );
  arrive(s, ctx, depth, false);
  if (shards > 0) ctx.addShards(s, shards);
  ctx.grantPacks(s, packs);
  return { depth, shards, packs };
}

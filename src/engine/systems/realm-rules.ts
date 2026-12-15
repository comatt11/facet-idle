/**
 * Elemental Realms: the six realm rules and their socket elements (E3).
 *
 * Contract (E0): Mods.realm.rules holds each rule's strength (1 attuned there,
 * SIGIL_STRENGTH with its Sigil, else 0; economy.ts ruleStrengths). The lode
 * system already applies every rule field of Mods.damage at its neutral
 * default: bossHpMult, weakTapPauseS (BossFight.pausedS), armorShedS,
 * erosionPerS, and emplacements applies chevronRateMult / chevronDamageMult.
 * Brittle and Geode weights are Mods.damage.traitWeightBonus; Burn's shorter
 * timer is a negative Mods.damage.bossTimeS.
 *
 * This system:
 * - mods: socket elements (Kindle, Surge, Chill, Thorn, Grit, Anneal) into
 *   Mods.realm.ruleBoost; rule strengths x boosts into Mods.damage; paired
 *   mastery in the attuned realm's layer.
 * - tick: Burn stacks and their damage, Flow carry, Seed ripening.
 * - lodeBroken: Burn reset, Flow carry, Seed drops.
 * - action collectOffline: Seeds ripen while away; Flow's Return Haul +50%.
 * - collectSeeds: ripe Seeds become Bloom-sealed packs.
 *
 * Every number scales with the rule's strength, so a Sigil runs it at 25%.
 * No Dust income outside lode damage: Burn, Flow and Erosion only damage lodes.
 */
import {
  LODE_TUNING,
  PAIRED_MASTERY_DAMAGE,
  REALM_FAMILIES,
  REALM_RULES,
  pairedSurfaceFamily,
  realmOfFamily,
  type Content,
  type Family,
  type FocusEffect,
  type RealmRuleId,
} from '@facet/content';
import type { Mods } from '../economy';
import type { GameState, QueuedPack } from '../types';
import { haulSize, haulTier } from './commissions';
import { bestDustTier, damageLode, lodeDps, lodeFamily } from './lode';
import { socketElementPoints } from './sockets';
import type { EngineSystem, SystemContext } from './types';

/** Rule numbers at full strength (attuned). A Sigil scales each by SIGIL_STRENGTH. */
export const RULE_TUNING = {
  burn: {
    /** Stacks gained per second while turrets hit the lode. */
    stacksPerS: 2,
    maxStacks: 20,
    /** Each stack deals this share of turret damage per second (20 stacks = +40%). */
    dpsPerStack: 0.02,
    /** Seconds off every boss timer. */
    bossTimeS: 5,
  },
  flow: {
    /** Share of overkill damage carried into the next lode. */
    carryShare: 1,
    /** Return Haul packs x(1 + this). */
    haulBonus: 0.5,
  },
  freeze: {
    /** Seconds a weak-point tap pauses the boss timer. */
    pauseS: 2,
    /** Boss HP x(1 + this). */
    bossHp: 0.5,
    /** Brittle weight x(1 + this): 3x as common. */
    brittleWeight: 2,
  },
  growth: {
    /** Chance a normal (not farm) lode drops a Seed. */
    seedChance: 0.05,
    /** Chance a boss drops a Seed. */
    bossSeedChance: 0.5,
    /** Seconds from planted to ripe. */
    ripenS: 600,
    /** Seeds growing or ripe at most; more drops are lost. */
    maxSeeds: 12,
    /** Geode weight x(1 + this): 2x as common. */
    geodeWeight: 1,
  },
  erosion: {
    /** Share of max HP a lode loses per second. */
    perS: 0.01,
    /** Seconds into a fight before an Armored boss sheds its armour (divided by strength). */
    armorShedS: 10,
  },
  temper: {
    /** Chevron rate x(1 + this). */
    chevronRate: 1,
    /** Chevron damage x(1 + this). */
    chevronDamage: 1,
    /** Boss HP x(1 + this). */
    bossHp: 0.25,
  },
  /** Chill can take boss HP down to this share at most. */
  chillFloor: 0.5,
} as const;

/** The rule each elemental socket element boosts. */
const BOOST_RULE: Partial<Record<FocusEffect['kind'], RealmRuleId>> = {
  burnDamage: 'burn',
  carryDamage: 'flow',
  bossHp: 'freeze',
  seedChance: 'growth',
  erosionRate: 'erosion',
  chevronDamage: 'temper',
};

const zeroRules = (): Record<RealmRuleId, number> =>
  Object.fromEntries(REALM_RULES.map((r) => [r, 0])) as Record<RealmRuleId, number>;

/** Socket boosts per rule: points x perPoint of each elemental element. */
export function ruleBoosts(s: Readonly<GameState>, content: Content): Record<RealmRuleId, number> {
  const out = zeroRules();
  for (const [el, p] of socketElementPoints(s, content)) {
    const rule = BOOST_RULE[el.effect.kind];
    if (rule && p) out[rule] += p * el.effect.perPoint;
  }
  return out;
}

const traitWeight = (content: Content, id: string): number =>
  content.lodeTraits.find((t) => t.id === id)?.weight ?? 0;

/** Turn rule strengths and boosts into Mods.damage fields; add paired mastery. */
export function applyRuleMods(s: Readonly<GameState>, content: Content, m: Mods): void {
  const boost = ruleBoosts(s, content);
  m.realm.ruleBoost = boost;
  const k = m.realm.rules;
  const d = m.damage;
  const T = RULE_TUNING;
  const bonus = { ...d.traitWeightBonus };

  if (k.burn > 0) d.bossTimeS -= T.burn.bossTimeS * k.burn;
  if (k.freeze > 0) {
    d.weakTapPauseS = Math.max(d.weakTapPauseS, T.freeze.pauseS * k.freeze);
    d.bossHpMult *= 1 + T.freeze.bossHp * k.freeze;
    d.bossHpMult *= Math.max(T.chillFloor, 1 - boost.freeze);
    const w = traitWeight(content, 'brittle');
    if (w > 0) bonus.brittle = (bonus.brittle ?? 0) + w * T.freeze.brittleWeight * k.freeze;
  }
  if (k.growth > 0) {
    const w = traitWeight(content, 'geode');
    if (w > 0) bonus.geode = (bonus.geode ?? 0) + w * T.growth.geodeWeight * k.growth;
  }
  if (k.erosion > 0) {
    d.erosionPerS += T.erosion.perS * k.erosion * (1 + boost.erosion);
    d.armorShedS = T.erosion.armorShedS / k.erosion;
  }
  if (k.temper > 0) {
    d.chevronRateMult *= 1 + T.temper.chevronRate * k.temper;
    d.chevronDamageMult *= (1 + T.temper.chevronDamage * k.temper) * (1 + boost.temper);
    d.bossHpMult *= 1 + T.temper.bossHp * k.temper;
  }
  d.traitWeightBonus = bonus;

  // Paired mastery (schema 8): each realm family pairs with its column's surface
  // family. In that family's layers damage is x(1 + masteryDamage x its mastery +
  // PAIRED_MASTERY_DAMAGE x paired mastery). The lode system reads mastery[layer
  // family], so the paired term is folded into it.
  const cur = m.realm.current;
  const md = LODE_TUNING.masteryDamage;
  if (cur !== null && md > 0 && content.realms.some((r) => r.id === cur)) {
    let mastery: Record<Family, number> | null = null;
    for (const f of REALM_FAMILIES[cur]) {
      const paired = d.mastery[pairedSurfaceFamily(f)] ?? 0;
      if (!(paired > 0)) continue;
      mastery ??= { ...d.mastery };
      mastery[f] = (mastery[f] ?? 0) + (PAIRED_MASTERY_DAMAGE / md) * paired;
    }
    if (mastery) d.mastery = mastery;
  }
}

/** Burn damage per second at `stacks` against the current lode. */
export function burnDps(
  s: Readonly<GameState>,
  content: Content,
  m: Mods,
  stacks = s.run.rules.burnStacks,
): number {
  const k = m.realm.rules.burn;
  if (!(k > 0) || !(stacks > 0)) return 0;
  return (
    lodeDps(s, content, m) *
    stacks *
    RULE_TUNING.burn.dpsPerStack *
    k *
    (1 + m.realm.ruleBoost.burn)
  );
}

function tickBurn(s: GameState, dtS: number, ctx: SystemContext): void {
  const r = s.run.rules;
  const k = ctx.mods.realm.rules.burn;
  if (!(k > 0) || !(lodeDps(s, ctx.content, ctx.mods) > 0)) {
    r.burnStacks = 0;
    r.burnDps = 0;
    return;
  }
  const B = RULE_TUNING.burn;
  r.burnStacks = Math.min(B.maxStacks, r.burnStacks + B.stacksPerS * dtS);
  r.burnDps = burnDps(s, ctx.content, ctx.mods);
  damageLode(s, r.burnDps * dtS, ctx);
}

function tickSeeds(s: GameState, dtS: number): void {
  const seeds = s.realm.seeds;
  if (!seeds.some((x) => x.ripensInS > 0)) return;
  s.realm.seeds = seeds.map((x) =>
    x.ripensInS > 0 ? { ripensInS: Math.max(0, x.ripensInS - dtS) } : x,
  );
}

function plantSeed(s: GameState, boss: boolean, farming: boolean, ctx: SystemContext): void {
  const k = ctx.mods.realm.rules.growth;
  if (!(k > 0) || farming) return;
  const G = RULE_TUNING.growth;
  if (s.realm.seeds.length >= G.maxSeeds) return;
  const chance = Math.min(
    1,
    (boss ? G.bossSeedChance : G.seedChance) * k * (1 + ctx.mods.realm.ruleBoost.growth),
  );
  if (!(ctx.withRng(s, (rng) => rng.next()) < chance)) return;
  s.realm.seeds = [...s.realm.seeds, { ripensInS: G.ripenS }];
  ctx.events.emit('seed.planted', { seeds: s.realm.seeds.length });
}

/**
 * The pack a ripe Seed becomes: the best Dust tier, sealed to a Nature family:
 * the current layer's when it is one (schema 8: Nature has six), else Bloom.
 */
export function seedPack(s: Readonly<GameState>, content: Content): QueuedPack {
  const layer = lodeFamily(s.run.lode, s.realm.current);
  const family = realmOfFamily(layer) === 'nature' ? layer : 'bloom';
  return { tier: bestDustTier(s, content), seal: 'family', family, source: 'seed' };
}

/** Collect every ripe Seed: each becomes a Bloom-sealed pack. (E3) */
export function collectSeeds(s: GameState, ctx: SystemContext): void {
  const ripe = s.realm.seeds.filter((x) => !(x.ripensInS > 0)).length;
  if (ripe === 0) return;
  s.realm.seeds = s.realm.seeds.filter((x) => x.ripensInS > 0);
  const packs = Array.from({ length: ripe }, () => seedPack(s, ctx.content));
  s.stats.seedsCollected += ripe;
  ctx.grantPacks(s, packs);
  ctx.events.emit('seed.ripe', { packs });
}

/** Extra Return Haul packs from Flow (unsealed): haul x haulBonus x strength, fraction rolled. */
function flowHaul(s: GameState, awayS: number, ctx: SystemContext): QueuedPack[] {
  const k = ctx.mods.realm.rules.flow;
  const n = haulSize(s, awayS);
  if (!(k > 0) || n <= 0) return [];
  const extra = n * RULE_TUNING.flow.haulBonus * k;
  const tier = haulTier(s, ctx.content);
  return ctx.withRng(s, (rng) => {
    const count = Math.floor(extra) + (rng.next() < extra % 1 ? 1 : 0);
    return Array.from({ length: count }, (): QueuedPack => ({
      tier,
      seal: null,
      family: null,
      source: 'haul',
    }));
  });
}

export const realmRulesSystem: EngineSystem = {
  id: 'realm-rules',

  mods(s, content, m) {
    applyRuleMods(s, content, m);
  },

  tick(s, dtS, ctx) {
    tickSeeds(s, dtS);
    // Flow: damage carried from the last break lands on the lode now.
    const carry = s.run.rules.carry;
    if (carry > 0) {
      s.run.rules.carry = 0;
      damageLode(s, carry, ctx);
    }
    tickBurn(s, dtS, ctx);
  },

  lodeBroken(s, info, ctx) {
    const r = s.run.rules;
    r.burnStacks = 0;
    r.burnDps = 0;
    const k = ctx.mods.realm.rules.flow;
    if (k > 0 && info.overkill > 0) {
      // Mortar's overkill carry already moves all of it: Flow adds only the share above 1.
      const share =
        RULE_TUNING.flow.carryShare * k * (1 + ctx.mods.realm.ruleBoost.flow) -
        (ctx.mods.damage.overkillCarry ? 1 : 0);
      if (share > 0) r.carry += info.overkill * share;
    }
    plantSeed(s, info.boss, info.farming, ctx);
  },

  action(s, a, ctx) {
    if (a.type !== 'collectOffline') return;
    tickSeeds(s, a.awayS);
    const packs = flowHaul(s, a.awayS, ctx);
    if (packs.length > 0) {
      a.result.haul.push(...packs);
      ctx.grantPacks(s, packs);
    }
  },
};

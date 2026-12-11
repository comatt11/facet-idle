/**
 * Armory (turret expansion). Owned by T2.
 *
 * Each hardpoint type has a permanent Mark from I to MARK_MAX, bought with
 * Shards (MARK_COSTS). Each Mark past I adds EmplacementDef.marks.perMark of the
 * type's Mark I numbers; Marks III and V each add one behaviour. Marks apply to
 * every placed copy of the type and survive Refine.
 *
 * Contract (T0): state (GameState.armory), markCost and armoryView are real.
 * Every new Mods.damage field the behaviours need (armorPierce, nextLodeChip,
 * geodeBestTier, geodeSealed, colossusBossMult) is already applied by lode.ts
 * and colossus.ts at its neutral default.
 *
 * T2: buyMark (Shards, mark.bought, Mark III sealed pack and Mark V Key,
 * stats.marksBought). The Mark-scaled effect and the behaviour flags of a type
 * are computed here (markedEffect, markBehaviours) and applied by
 * systems/emplacements.ts, which owns the ring maths. Every behaviour flag is
 * off at Mark I and markScale(1) is 1, so a Mark I ring matches schema 3.
 */
import type {
  Content,
  EmplacementDef,
  EmplacementEffect,
  EmplacementTypeId,
  SealId,
} from '@facet/content';
import { EMPLACEMENT_TYPES, SURFACE_FAMILIES, MARK_COSTS, MARK_MAX } from '@facet/content';
import { ActionError } from '../errors';
import type { ArmoryView, GameState, QueuedPack } from '../types';
import { bestDustTier } from './lode';
import type { EngineSystem, SystemContext } from './types';

/** Mark of a type in a save (1 when absent). */
export const markOf = (s: Readonly<GameState>, type: EmplacementTypeId): number =>
  s.armory.marks[type] ?? 1;

/** Shards to buy Mark `mark` (2..MARK_MAX); null past the top. */
export const markCost = (mark: number): number | null =>
  mark >= 2 && mark <= MARK_MAX ? (MARK_COSTS[mark] ?? null) : null;

/** Mark at which the first and second behaviours switch on. */
export const MARK_BEHAVIOUR_III = 3;
export const MARK_BEHAVIOUR_V = 5;

/** Behaviour numbers (plan: Armory table). */
export const MARK_TUNING = {
  /** Gatling III: share of the ramp kept through a break. */
  gatlingKeep: 0.5,
  /** Gatling V: ramp speed multiplier. */
  gatlingSpeed: 2,
  /** Mortar III: low-HP threshold. */
  mortarLowHpBelow: 0.35,
  /** Mortar V: share of the next lode's HP chipped on a break. */
  mortarChip: 0.1,
  /** Resonator III: strength of the boost to slots two away (x the neighbour bonus). */
  resonatorFarShare: 0.5,
  /** Prism Lance III: stack duration (s). */
  lanceStackS: 20,
  /** Prism Lance V: stack cap. */
  lanceMaxStacks: 40,
} as const;

/** Multiplier on a type's Mark I numbers: 1 + perMark x (mark - 1). Mark V at 0.25 = 2. */
export const markScale = (def: EmplacementDef, mark: number): number =>
  1 + def.marks.perMark * (Math.min(MARK_MAX, Math.max(1, mark)) - 1);

/**
 * A type's effect at a Mark: every Mark I number scaled by markScale, then the
 * Mark III / V numbers that replace one (Mortar threshold, Lance duration and
 * cap). Multipliers scale their bonus part (Lancer x3 boss -> 1 + 2 x scale).
 * Rates and durations that a behaviour owns are not scaled.
 */
export function markedEffect(def: EmplacementDef, mark: number): EmplacementEffect {
  const k = markScale(def, mark);
  const iii = mark >= MARK_BEHAVIOUR_III;
  const v = mark >= MARK_BEHAVIOUR_V;
  const e = def.effect;
  switch (e.kind) {
    case 'lancer':
      return { ...e, damage: e.damage * k, bossMult: 1 + (e.bossMult - 1) * k };
    case 'gatling':
      return {
        ...e,
        rampPerS: e.rampPerS * (v ? MARK_TUNING.gatlingSpeed : 1),
        rampCap: e.rampCap * k,
      };
    case 'mortar':
      return {
        ...e,
        lowHpBelow: iii ? Math.max(e.lowHpBelow, MARK_TUNING.mortarLowHpBelow) : e.lowHpBelow,
        lowHpBonus: e.lowHpBonus * k,
      };
    case 'prospector': {
      const traitWeightBonus: typeof e.traitWeightBonus = {};
      for (const [t, w] of Object.entries(e.traitWeightBonus))
        (traitWeightBonus as Record<string, number>)[t] = (w ?? 0) * k;
      return { ...e, shardMult: 1 + (e.shardMult - 1) * k, traitWeightBonus };
    }
    case 'resonator':
      return { ...e, neighbourBonus: e.neighbourBonus * k };
    case 'prismLance':
      return {
        ...e,
        critDamagePerStack: e.critDamagePerStack * k,
        stackS: iii ? Math.max(e.stackS, MARK_TUNING.lanceStackS) : e.stackS,
        maxStacks: v ? Math.max(e.maxStacks, MARK_TUNING.lanceMaxStacks) : e.maxStacks,
      };
  }
}

/** Behaviours that are flags rather than numbers. All false at Mark I and II. */
export interface MarkBehaviours {
  /** Lancer III: its damage share ignores Armored. */
  lancerPierce: boolean;
  /** Lancer V: the boss multiplier also applies to the Colossus. */
  lancerColossus: boolean;
  /** Gatling III: share of the ramp kept through a break (0 = reset). */
  gatlingKeep: number;
  /** Mortar V: share of the next lode's HP chipped on a break. */
  mortarChip: number;
  /** Prospector III: Geode packs are the best unlocked tier. */
  geodeBestTier: boolean;
  /** Prospector V: Geode packs arrive sealed. */
  geodeSealed: boolean;
  /** Resonator III: share of the bonus given to slots two away (0 = none). */
  resonatorFar: number;
  /** Resonator V: a turret it boosts ignores the copy penalty. */
  resonatorNoCopyPenalty: boolean;
}

export function markBehaviours(type: EmplacementTypeId, mark: number): MarkBehaviours {
  const iii = mark >= MARK_BEHAVIOUR_III;
  const v = mark >= MARK_BEHAVIOUR_V;
  return {
    lancerPierce: type === 'lancer' && iii,
    lancerColossus: type === 'lancer' && v,
    gatlingKeep: type === 'gatling' && iii ? MARK_TUNING.gatlingKeep : 0,
    mortarChip: type === 'mortar' && v ? MARK_TUNING.mortarChip : 0,
    geodeBestTier: type === 'prospector' && iii,
    geodeSealed: type === 'prospector' && v,
    resonatorFar: type === 'resonator' && iii ? MARK_TUNING.resonatorFarShare : 0,
    resonatorNoCopyPenalty: type === 'resonator' && v,
  };
}

/** Derived.armory. */
export function armoryView(s: Readonly<GameState>, _content: Content): ArmoryView {
  let totalMarks = 0;
  const types = EMPLACEMENT_TYPES.map((id) => {
    const mark = markOf(s, id);
    totalMarks += mark - 1;
    const nextCost = markCost(mark + 1);
    return {
      id,
      mark,
      unlocked: s.emplacements.unlocked.includes(id),
      nextCost,
      affordable: nextCost !== null && s.currencies.shards >= nextCost,
    };
  });
  return { types, totalMarks };
}

/** Weighted seal pick (null when content has no seals). */
function pickSeal(content: Content, u: number): SealId | null {
  const seals = content.seals.filter((x) => x.weight > 0);
  const total = seals.reduce((a, x) => a + x.weight, 0);
  let x = u * total;
  for (const sd of seals) {
    x -= sd.weight;
    if (x < 0) return sd.id;
  }
  return seals.length > 0 ? seals[seals.length - 1]!.id : null;
}

/** Mark III reward: one sealed pack at the best unlocked Dust tier, seal from the save's RNG. */
export function markPack(s: GameState, ctx: SystemContext): QueuedPack {
  const tier = bestDustTier(s, ctx.content);
  return ctx.withRng(s, (rng) => {
    const seal = pickSeal(ctx.content, rng.next());
    const family = seal === 'family' ? SURFACE_FAMILIES[rng.int(SURFACE_FAMILIES.length)]! : null;
    return { tier, seal, family, source: 'armory' as const };
  });
}

/**
 * Buy the next Mark of a type: Shards, permanent. Mark III pays one sealed
 * pack at the best unlocked tier, Mark V one Key. Marks never go down, so each
 * reward pays once per type per save.
 */
export function buyMark(s: GameState, type: EmplacementTypeId, ctx: SystemContext): void {
  if (!EMPLACEMENT_TYPES.includes(type) || !ctx.content.emplacements.some((e) => e.id === type))
    throw new ActionError('invalid', `unknown emplacement ${type}`);
  if (!s.emplacements.unlocked.includes(type))
    throw new ActionError('locked', `${type} is not unlocked`);
  const mark = markOf(s, type) + 1;
  const cost = markCost(mark);
  if (cost === null) throw new ActionError('max-level', `${type} is at Mark ${MARK_MAX}`);
  if (s.currencies.shards < cost)
    throw new ActionError('insufficient-funds', `Mark ${mark} costs ${cost} Shards`);
  s.currencies.shards -= cost;
  s.armory = { ...s.armory, marks: { ...s.armory.marks, [type]: mark } };
  s.stats.marksBought += 1;
  const packs = mark === MARK_BEHAVIOUR_III ? [markPack(s, ctx)] : [];
  const keys = mark === MARK_BEHAVIOUR_V ? 1 : 0;
  ctx.grantPacks(s, packs);
  if (keys > 0) s.currencies.keys += keys;
  ctx.events.emit('mark.bought', { type, mark, reward: { packs, keys } });
}

export const armorySystem: EngineSystem = {
  id: 'armory',
};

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
 * stats.marksBought). The Mark-scaled passive and ult of a type are computed
 * here (markedEffect, markedUlt) and applied by systems/emplacements.ts, which
 * owns the ring maths. markScale(1) is 1, so Mark I is the content's numbers.
 */
import type {
  Content,
  EmplacementDef,
  EmplacementEffect,
  EmplacementTypeId,
  SealId,
  UltDef,
  UltEffect,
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

/** Mark III / V numbers (hardpoint redesign, schema 7). */
export const MARK_TUNING = {
  /** Mark III: ult charge time multiplier (25% faster). */
  chargeMult: 0.75,
  /** Gatling V: Bullet Storm duration (s). */
  bulletStormS: 25,
  /** Railgun V: Piercer depths. */
  piercerDepths: 15,
  /** Orbital V: Starfall share of the Colossus's max HP. */
  starfallColossus: 0.35,
  /** Smelter V: Gold Rush duration (s). */
  goldRushS: 90,
  /** Beacon V: Overdrive fill. */
  overdriveFill: 1,
  /** Tesla Coil V: Storm Cage damage multiplier before Mark scaling. */
  stormCageMult: 20,
} as const;

/** Multiplier on a type's Mark I numbers: 1 + perMark x (mark - 1). Mark V at 0.25 = 2. */
export const markScale = (def: EmplacementDef, mark: number): number =>
  1 + def.marks.perMark * (Math.min(MARK_MAX, Math.max(1, mark)) - 1);

/** A multiplier whose bonus part scales: x3 at k 2 = x5. */
const scaleMult = (mult: number, k: number): number => 1 + (mult - 1) * k;

/**
 * A type's passive at a Mark: every bonus part of the Mark I numbers scaled by
 * markScale. Periods and spin-up times are not scaled.
 */
export function markedEffect(def: EmplacementDef, mark: number): EmplacementEffect {
  const k = markScale(def, mark);
  const e = def.effect;
  switch (e.kind) {
    case 'gatling':
      return { ...e, mult: scaleMult(e.mult, k), spinMax: scaleMult(e.spinMax, k) };
    case 'railgun':
      return { ...e, hpShare: e.hpShare * k, bossHpShare: e.bossHpShare * k };
    case 'orbital':
      return { ...e, bossMult: scaleMult(e.bossMult, k) };
    case 'smelter':
      return { ...e, dustMult: scaleMult(e.dustMult, k), shardMult: scaleMult(e.shardMult, k) };
    case 'beacon':
      return { ...e, neighbourBonus: e.neighbourBonus * k, chargeBonus: e.chargeBonus * k };
    case 'tesla':
      return { ...e, perTurret: e.perTurret * k };
  }
}

/**
 * A type's ult at a Mark: Mark III charges it 25% faster, Mark V applies the
 * type's upgrade (MARK_TUNING), and multipliers scale with markScale.
 */
export function markedUlt(def: EmplacementDef, mark: number): UltDef {
  const k = markScale(def, mark);
  const iii = mark >= MARK_BEHAVIOUR_III;
  const v = mark >= MARK_BEHAVIOUR_V;
  const u = def.ult;
  const chargeS = u.chargeS * (iii ? MARK_TUNING.chargeMult : 1);
  const e = u.effect;
  let effect: UltEffect;
  switch (e.kind) {
    case 'bulletStorm':
      effect = {
        ...e,
        damageMult: scaleMult(e.damageMult, k),
        durationS: v ? Math.max(e.durationS, MARK_TUNING.bulletStormS) : e.durationS,
      };
      break;
    case 'piercer':
      effect = { ...e, depths: v ? Math.max(e.depths, MARK_TUNING.piercerDepths) : e.depths };
      break;
    case 'starfall':
      effect = {
        ...e,
        dropMult: scaleMult(e.dropMult, k),
        colossusHpShare: v
          ? Math.max(e.colossusHpShare, MARK_TUNING.starfallColossus)
          : e.colossusHpShare,
      };
      break;
    case 'goldRush':
      effect = {
        ...e,
        rewardMult: scaleMult(e.rewardMult, k),
        durationS: v ? Math.max(e.durationS, MARK_TUNING.goldRushS) : e.durationS,
      };
      break;
    case 'overdrive':
      effect = { ...e, fill: v ? Math.max(e.fill, MARK_TUNING.overdriveFill) : e.fill };
      break;
    case 'stormCage':
      effect = {
        ...e,
        damageMult: scaleMult(
          v ? Math.max(e.damageMult, MARK_TUNING.stormCageMult) : e.damageMult,
          k,
        ),
      };
      break;
  }
  return { ...u, chargeS, effect };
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

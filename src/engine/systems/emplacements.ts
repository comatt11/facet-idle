/**
 * Emplacements (Phase 2, expansion plan feature 11). Owned by Y1.
 *
 * Six hardpoints ring the gem. Slot i opens when the run owns
 * HARDPOINT_OPEN_AT[i] turrets (the first six Seams). The loadout and the
 * unlocked types persist through Refine; the battery state (Gatling ramp,
 * Prism Lance stacks) resets with the run.
 *
 * Y1 implements the mods hook (fill m.damage from the open loadout: lode.ts
 * already applies every DamageMods field), the tick hook (Gatling ramp, reset
 * when stats.lodesBroken moves off battery.gatlingLode; Prism Lance stacks),
 * unlock checks (emit emplacement.unlocked), hardpoint.open on buyMine, and the
 * two actions.
 */
import type {
  Content,
  EmplacementDef,
  EmplacementEffect,
  EmplacementTypeId,
  LodeTraitId,
} from '@facet/content';
import { EMPLACEMENT_COPY_STRENGTH, HARDPOINT_COUNT, HARDPOINT_OPEN_AT } from '@facet/content';
import type { Mods } from '../economy';
import { turretFire } from '../economy';
import { ActionError } from '../errors';
import type { EmplacementView, GameState, HardpointView } from '../types';
import type { EngineSystem, SystemContext } from './types';

/** Hardpoints open this run. */
export const openHardpoints = (s: Readonly<GameState>): number =>
  HARDPOINT_OPEN_AT.filter((at) => s.run.mines >= at).length;

/** Ring neighbours of a slot. */
export const neighbours = (slot: number): [number, number] => [
  (slot + HARDPOINT_COUNT - 1) % HARDPOINT_COUNT,
  (slot + 1) % HARDPOINT_COUNT,
];

/**
 * Effective strength per slot: 1st / 2nd / 3rd+ copy of a type (slot order)
 * at EMPLACEMENT_COPY_STRENGTH, times (1 + bonus) for each open Resonator
 * neighbour. Closed and empty slots are 0. Resonators boost but deal nothing.
 */
export function hardpointStrengths(
  s: Readonly<GameState>,
  content: Content,
): { strength: number[]; boostedBy: number[][] } {
  const open = openHardpoints(s);
  const loadout = s.emplacements.loadout;
  const seen = new Map<EmplacementTypeId, number>();
  const strength: number[] = [];
  for (let i = 0; i < HARDPOINT_COUNT; i++) {
    const type = i < open ? (loadout[i] ?? null) : null;
    if (type === null) {
      strength.push(0);
      continue;
    }
    const n = seen.get(type) ?? 0;
    seen.set(type, n + 1);
    strength.push(EMPLACEMENT_COPY_STRENGTH[Math.min(n, EMPLACEMENT_COPY_STRENGTH.length - 1)]!);
  }
  const boostedBy: number[][] = strength.map(() => []);
  for (let i = 0; i < HARDPOINT_COUNT; i++) {
    if (strength[i] === 0 || loadout[i] !== 'resonator') continue;
    const def = content.emplacements.find((e) => e.id === 'resonator');
    const bonus = def?.effect.kind === 'resonator' ? def.effect.neighbourBonus : 0;
    for (const j of neighbours(i)) {
      if (strength[j] === 0 || loadout[j] === 'resonator') continue;
      strength[j] = strength[j]! * (1 + bonus * strength[i]!);
      boostedBy[j]!.push(i);
    }
  }
  return { strength, boostedBy };
}

type EffectOf<K extends EmplacementEffect['kind']> = Extract<EmplacementEffect, { kind: K }>;

/** The content entry of a type, or undefined when content does not define it. */
const defOf = (content: Content, id: EmplacementTypeId): EmplacementDef | undefined =>
  content.emplacements.find((e) => e.id === id);

/** The effect of a type when its kind matches, else undefined. */
function effectOf<K extends EmplacementEffect['kind']>(
  content: Content,
  id: EmplacementTypeId,
  kind: K,
): EffectOf<K> | undefined {
  const e = defOf(content, id)?.effect;
  return e?.kind === kind ? (e as EffectOf<K>) : undefined;
}

/**
 * Summed effective strength per type over the open ring. Copies of one type
 * add (1 + 0.7 + 0.5 ..., Resonator boosts included), so every effect below
 * scales by this sum: a full-strength copy gives the content number exactly.
 */
export function typeStrengths(
  s: Readonly<GameState>,
  content: Content,
): Partial<Record<EmplacementTypeId, number>> {
  const { strength } = hardpointStrengths(s, content);
  const out: Partial<Record<EmplacementTypeId, number>> = {};
  for (let i = 0; i < HARDPOINT_COUNT; i++) {
    const t = s.emplacements.loadout[i];
    if (!t || !(strength[i]! > 0)) continue;
    out[t] = (out[t] ?? 0) + strength[i]!;
  }
  return out;
}

/** Live Gatling damage bonus (0 = none): ramp fraction x summed strength. */
function gatlingBonus(s: Readonly<GameState>, content: Content, st: number): number {
  const g = effectOf(content, 'gatling', 'gatling');
  if (!g || !(st > 0)) return 0;
  return Math.min(g.rampCap, s.run.battery.gatlingRampS * g.rampPerS) * st;
}

/** Prism Lance crit damage bonus (added to the crit multiplier) from live stacks. */
function lanceCritBonus(s: Readonly<GameState>, content: Content, st: number): number {
  const l = effectOf(content, 'prism-lance', 'prismLance');
  if (!l || !(st > 0)) return 0;
  return Math.min(l.maxStacks, s.run.battery.lanceStacks) * l.critDamagePerStack * st;
}

/**
 * Mods hook: fill Mods.damage from the open ring. Damage only; Dust is untouched.
 * Lancer +20% damage and x3 against bosses; Gatling ramp; Mortar overkill carry
 * and +50% under 25% HP; Prospector lode Shards x2 and trait weight; Prism Lance
 * crit damage as the expected-damage ratio at the current crit chance.
 */
export function applyEmplacementMods(s: Readonly<GameState>, content: Content, m: Mods): void {
  const st = typeStrengths(s, content);
  const d = m.damage;
  for (const id of Object.keys(st) as EmplacementTypeId[]) {
    const k = st[id]!;
    const e = defOf(content, id)?.effect;
    if (!e) continue;
    switch (e.kind) {
      case 'lancer':
        d.mult *= 1 + e.damage * k;
        d.bossMult *= 1 + (e.bossMult - 1) * k;
        break;
      case 'gatling':
        d.mult *= 1 + gatlingBonus(s, content, k);
        break;
      case 'mortar':
        d.overkillCarry = true;
        d.lowHpBelow = Math.max(d.lowHpBelow, e.lowHpBelow);
        d.lowHpMult *= 1 + e.lowHpBonus * k;
        break;
      case 'prospector': {
        d.shardMult *= 1 + (e.shardMult - 1) * k;
        const bonus: Partial<Record<LodeTraitId, number>> = { ...d.traitWeightBonus };
        for (const [trait, w] of Object.entries(e.traitWeightBonus) as [LodeTraitId, number][])
          bonus[trait] = (bonus[trait] ?? 0) + w * k;
        d.traitWeightBonus = bonus;
        break;
      }
      case 'prismLance': {
        const b = lanceCritBonus(s, content, k);
        const c = Math.min(1, Math.max(0, m.critChance));
        const base = 1 - c + c * m.critMult;
        if (b > 0 && c > 0 && base > 0) d.mult *= (base + c * b) / base;
        break;
      }
      case 'resonator':
        break; // boosts neighbours inside hardpointStrengths
    }
  }
}

// ---------------------------------------------------------------------------
// Unlocks
// ---------------------------------------------------------------------------

const trackedIds = new WeakMap<Content, ReadonlySet<string>>();
/** Trophies (tracked achievements) unlocked so far. */
export function trophyCount(s: Readonly<GameState>, content: Content): number {
  let ids = trackedIds.get(content);
  if (!ids) {
    ids = new Set(content.achievements.filter((a) => a.track !== undefined).map((a) => a.id));
    trackedIds.set(content, ids);
  }
  let n = 0;
  for (const id of new Set(s.achievements)) if (ids.has(id)) n++;
  return n;
}

const ratio = (have: number, need: number): number =>
  need > 0 ? Math.min(1, Math.max(0, have / need)) : 1;

/** Progress 0..1 toward a type's unlock. A Prism unlock is 1 only when it can be bought. */
export function unlockProgress(
  s: Readonly<GameState>,
  content: Content,
  def: EmplacementDef,
): number {
  const u = def.unlock;
  switch (u.kind) {
    case 'start':
      return 1;
    case 'depthRecord':
      return ratio(s.records.bestDepth, u.depth);
    case 'trophies':
      return ratio(trophyCount(s, content), u.count);
    case 'refines':
      return ratio(s.refines, u.count);
    case 'depthAndPrisms':
      // Half for the depth record, half for the Prisms in hand.
      return s.records.bestDepth < u.depth
        ? 0.5 * ratio(s.records.bestDepth, u.depth)
        : 0.5 + 0.5 * ratio(s.currencies.prisms, u.prisms);
  }
}

/** A Prism unlock whose depth record is met and whose Prisms are in hand. */
export function unlockBuyable(s: Readonly<GameState>, def: EmplacementDef): boolean {
  const u = def.unlock;
  return (
    u.kind === 'depthAndPrisms' &&
    !s.emplacements.unlocked.includes(def.id) &&
    s.records.bestDepth >= u.depth &&
    s.currencies.prisms >= u.prisms
  );
}

/** Unlock every type whose free condition is met; emit emplacement.unlocked once each. */
export function settleUnlocks(s: GameState, ctx: SystemContext): void {
  for (const def of ctx.content.emplacements) {
    if (def.unlock.kind === 'depthAndPrisms') continue;
    if (s.emplacements.unlocked.includes(def.id)) continue;
    if (unlockProgress(s, ctx.content, def) < 1) continue;
    s.emplacements = { ...s.emplacements, unlocked: [...s.emplacements.unlocked, def.id] };
    ctx.events.emit('emplacement.unlocked', { id: def.id });
  }
}

// ---------------------------------------------------------------------------
// View and actions
// ---------------------------------------------------------------------------

/** Derived.emplacements. */
export function emplacementView(
  s: Readonly<GameState>,
  content: Content,
  _m: Mods,
): EmplacementView {
  const open = openHardpoints(s);
  const { strength, boostedBy } = hardpointStrengths(s, content);
  const hardpoints: HardpointView[] = HARDPOINT_OPEN_AT.map((opensAt, slot) => ({
    slot,
    open: slot < open,
    opensAt,
    type: s.emplacements.loadout[slot] ?? null,
    strength: strength[slot]!,
    boostedBy: boostedBy[slot]!,
  }));
  const unlocked = s.emplacements.unlocked;
  const st = typeStrengths(s, content);
  return {
    hardpoints,
    openCount: open,
    unlocked: [...unlocked],
    locked: content.emplacements
      .filter((e) => !unlocked.includes(e.id))
      .map((e) => ({
        id: e.id,
        progress: unlockProgress(s, content, e),
        buyable: unlockBuyable(s, e),
      })),
    gatlingBonus: gatlingBonus(s, content, st.gatling ?? 0),
    lanceStacks: (st['prism-lance'] ?? 0) > 0 ? s.run.battery.lanceStacks : 0,
  };
}

export function setHardpoint(
  s: GameState,
  slot: number,
  type: EmplacementTypeId | null,
  ctx: SystemContext,
): void {
  if (!Number.isInteger(slot) || slot < 0 || slot >= HARDPOINT_COUNT)
    throw new ActionError('invalid', `no hardpoint ${slot}`);
  if (type !== null) {
    if (!defOf(ctx.content, type)) throw new ActionError('invalid', `unknown emplacement ${type}`);
    if (!s.emplacements.unlocked.includes(type))
      throw new ActionError('locked', `${type} is not unlocked`);
  }
  const loadout = [...s.emplacements.loadout];
  while (loadout.length < HARDPOINT_COUNT) loadout.push(null);
  if (loadout[slot] === type) return;
  loadout[slot] = type;
  s.emplacements = { ...s.emplacements, loadout };
  ctx.events.emit('emplacement.placed', { slot, type });
}

export function unlockEmplacement(s: GameState, id: EmplacementTypeId, ctx: SystemContext): void {
  const def = defOf(ctx.content, id);
  if (!def) throw new ActionError('invalid', `unknown emplacement ${id}`);
  const u = def.unlock;
  if (u.kind !== 'depthAndPrisms') throw new ActionError('invalid', `${id} is not bought`);
  if (s.emplacements.unlocked.includes(id))
    throw new ActionError('not-available', `${id} is already unlocked`);
  if (s.records.bestDepth < u.depth)
    throw new ActionError('locked', `${id} needs depth record ${u.depth}`);
  if (s.currencies.prisms < u.prisms)
    throw new ActionError('insufficient-funds', `${id} costs ${u.prisms} Prisms`);
  s.currencies.prisms -= u.prisms;
  s.emplacements = { ...s.emplacements, unlocked: [...s.emplacements.unlocked, id] };
  ctx.events.emit('emplacement.unlocked', { id });
}

// ---------------------------------------------------------------------------
// Battery (per-run Gatling ramp, Prism Lance stacks)
// ---------------------------------------------------------------------------

/** Advance the Gatling ramp and Prism Lance stacks by dtS. */
export function tickBattery(s: GameState, dtS: number, ctx: SystemContext): void {
  const st = typeStrengths(s, ctx.content);
  const b = s.run.battery;
  // Gatling: ramp on one lode; a break (stats.lodesBroken moved) restarts it.
  const g = effectOf(ctx.content, 'gatling', 'gatling');
  if (g && (st.gatling ?? 0) > 0 && g.rampPerS > 0) {
    if (b.gatlingLode !== s.stats.lodesBroken) {
      b.gatlingLode = s.stats.lodesBroken;
      b.gatlingRampS = 0;
    }
    b.gatlingRampS = Math.min(g.rampCap / g.rampPerS, b.gatlingRampS + dtS);
  } else if (b.gatlingRampS !== 0 || b.gatlingLode !== s.stats.lodesBroken) {
    b.gatlingRampS = 0;
    b.gatlingLode = s.stats.lodesBroken;
  }
  // Prism Lance: each crit adds a stack lasting stackS. With crits arriving at
  // rate r the stacks settle at min(maxStacks, r x stackS); move toward that
  // exactly over dtS. When crits stop, the last stacks expire stackS later.
  const l = effectOf(ctx.content, 'prism-lance', 'prismLance');
  if (l && (st['prism-lance'] ?? 0) > 0 && l.stackS > 0) {
    const f = turretFire(s, ctx.mods);
    const rate = s.run.mines > 0 ? f.shotsPerS * f.boltsPerShot * Math.max(0, f.critChance) : 0;
    const target = Math.min(l.maxStacks, rate * l.stackS);
    b.lanceStacks = target + (b.lanceStacks - target) * Math.exp(-dtS / l.stackS);
    if (rate > 0) b.lanceLeftS = l.stackS;
    else {
      b.lanceLeftS = Math.max(0, b.lanceLeftS - dtS);
      if (b.lanceLeftS === 0) b.lanceStacks = 0;
    }
  } else {
    b.lanceStacks = 0;
    b.lanceLeftS = 0;
  }
}

export const emplacementsSystem: EngineSystem = {
  id: 'emplacements',
  mods: applyEmplacementMods,
  tick(s, dtS, ctx) {
    tickBattery(s, dtS, ctx);
    settleUnlocks(s, ctx);
  },
  refine(s, ctx) {
    settleUnlocks(s, ctx);
  },
  action(s, a, ctx) {
    if (a.type === 'buyMine') {
      const slot = HARDPOINT_OPEN_AT.indexOf(s.run.mines);
      if (slot >= 0) ctx.events.emit('hardpoint.open', { slot });
    }
    settleUnlocks(s, ctx);
  },
};

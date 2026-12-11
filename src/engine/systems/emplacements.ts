/**
 * Hardpoints (Phase 2; redesigned in schema 7, 2026-12-11).
 *
 * Six hardpoints ring the gem (seven with the Seventh Hardpoint Essence perk).
 * Slot i opens when the run's lode depth reaches hardpointOpensAt(s)[i]
 * (HARDPOINT_OPEN_DEPTH: every 50 depths, then EXTRA_HARDPOINT_OPEN_DEPTH) and
 * closes again on Refine. The loadout and the unlocked types persist through
 * Refine; the battery state (Gatling spin, Railgun timer, ult charges and
 * timers, veterancy) resets with the run.
 *
 * Each type has a passive (applyEmplacementMods, tickBattery) scaled by the
 * summed copy strength, and an ult: every open, manned slot charges its own
 * over the ult's chargeS (Beacon neighbours faster, offline time counts); the
 * player fires it with fireUlt. Ults are read at the type's Mark (armory.ts
 * markedUlt) and are not scaled by copy strength.
 *
 * Veterancy: each open, manned slot counts the lodes broken while its current
 * type stands there this run; thresholds award chevrons, each +2% ring damage.
 * Swapping the type restarts the slot; a Refine restarts all (battery state).
 */
import type {
  Content,
  EmplacementDef,
  EmplacementEffect,
  EmplacementTypeId,
  UltDef,
} from '@facet/content';
import { EMPLACEMENT_COPY_STRENGTH, HARDPOINT_COUNT, HARDPOINT_OPEN_DEPTH } from '@facet/content';
import type { Mods } from '../economy';
import { ActionError } from '../errors';
import type { ActiveUltView, EmplacementView, GameState, HardpointView } from '../types';
import { markedEffect, markedUlt, markOf } from './armory';
import { colossusDamage } from './colossus';
import { bestDustTier, breakShards, coreDust, damageLode, isBossDepth, traitDef } from './lode';
import type { EngineSystem, SystemContext } from './types';

/** Run depth at which each extra hardpoint (Seventh Hardpoint perk) opens. */
export const EXTRA_HARDPOINT_OPEN_DEPTH: readonly number[] = [350];

/**
 * Hardpoints in the ring: HARDPOINT_COUNT, plus the extra slots the loadout holds
 * (syncHardpoints pads it when an 'extraHardpoint' Essence perk is owned). Saves
 * keep the loadout at 6 or 7 entries, so the count needs no content lookup.
 */
export const hardpointCount = (s: Readonly<GameState>): number =>
  Math.min(
    HARDPOINT_COUNT + EXTRA_HARDPOINT_OPEN_DEPTH.length,
    Math.max(HARDPOINT_COUNT, s.emplacements.loadout.length),
  );

/** Run depth at which each slot opens: one entry per hardpoint in the ring. */
export const hardpointOpensAt = (s: Readonly<GameState>): readonly number[] => {
  const n = hardpointCount(s);
  return n === HARDPOINT_COUNT
    ? HARDPOINT_OPEN_DEPTH
    : [...HARDPOINT_OPEN_DEPTH, ...EXTRA_HARDPOINT_OPEN_DEPTH].slice(0, n);
};

/** Slots the owned Essence perks give the ring. */
export function hardpointSlotsFor(s: Readonly<GameState>, content: Content): number {
  let n = HARDPOINT_COUNT;
  for (const p of content.essencePerks)
    if (p.effect.kind === 'extraHardpoint' && s.realm.perks.includes(p.id)) n += p.effect.slots;
  return Math.min(n, HARDPOINT_COUNT + EXTRA_HARDPOINT_OPEN_DEPTH.length);
}

/** Pad the loadout to the ring size the owned perks give (empty new slots). */
export function syncHardpoints(s: GameState, content: Content): void {
  const n = hardpointSlotsFor(s, content);
  if (s.emplacements.loadout.length >= n) return;
  const loadout = [...s.emplacements.loadout];
  while (loadout.length < n) loadout.push(null);
  s.emplacements = { ...s.emplacements, loadout };
}

/** Veterancy chevrons: lodes broken in the slot for each, and damage per chevron. */
export const VETERANCY = {
  thresholds: [25, 50, 90, 140, 200] as readonly number[],
  damagePerChevron: 0.02,
} as const;

/** Chevrons for a lode count. */
export const chevronsFor = (lodes: number): number =>
  VETERANCY.thresholds.filter((t) => lodes >= t).length;

/** Per-slot veterancy (lodes, chevrons) as of the last tick. Tolerates saves without it. */
export function slotVeterancy(s: Readonly<GameState>): { lodes: number; chevrons: number }[] {
  const b = s.run.battery;
  return Array.from({ length: hardpointCount(s) }, (_, i) => {
    const type = s.emplacements.loadout[i] ?? null;
    const lodes =
      type !== null && b.vetTypes?.[i] === type ? Math.max(0, Number(b.vetLodes?.[i]) || 0) : 0;
    return { lodes, chevrons: chevronsFor(lodes) };
  });
}

/** Chevrons over the open, manned ring. */
export function ringChevrons(s: Readonly<GameState>): number {
  const open = openHardpoints(s);
  return slotVeterancy(s).reduce(
    (n, v, i) => n + (i < open && s.emplacements.loadout[i] ? v.chevrons : 0),
    0,
  );
}

/** Count lodes broken since the last tick into every open, manned slot. */
export function tickVeterancy(s: GameState, rateMult = 1): void {
  const b = s.run.battery;
  const broken = s.stats.lodesBroken;
  const prevBroken = typeof b.vetBroken === 'number' ? b.vetBroken : broken;
  // Elemental Realms (Temper): Mods.damage.chevronRateMult counts each lode more than once.
  const delta = Math.max(0, broken - prevBroken) * rateMult;
  const open = openHardpoints(s);
  const lodes: number[] = [];
  const types: (EmplacementTypeId | null)[] = [];
  let changed = b.vetBroken !== broken || !b.vetLodes || !b.vetTypes;
  const count = hardpointCount(s);
  for (let i = 0; i < count; i++) {
    const type = s.emplacements.loadout[i] ?? null;
    const same = type !== null && b.vetTypes?.[i] === type;
    let n = same ? Math.max(0, Number(b.vetLodes?.[i]) || 0) : 0;
    if (type !== null && i < open) n += delta;
    lodes.push(n);
    types.push(type);
    if (n !== b.vetLodes?.[i] || type !== (b.vetTypes?.[i] ?? null)) changed = true;
  }
  if (!changed) return;
  b.vetLodes = lodes;
  b.vetTypes = types;
  b.vetBroken = broken;
}

/** Hardpoints open this run: the run's lode depth has reached each slot's depth (Dallas, 2026-12-11). */
export const openHardpoints = (s: Readonly<GameState>): number =>
  hardpointOpensAt(s).filter((at) => s.run.lode.depth >= at).length;

/** Ring neighbours of a slot in a ring of `count` hardpoints. */
export const neighbours = (slot: number, count: number = HARDPOINT_COUNT): [number, number] => [
  (slot + count - 1) % count,
  (slot + 1) % count,
];

/**
 * Effective strength per slot: 1st / 2nd / 3rd+ copy of a type (slot order)
 * at EMPLACEMENT_COPY_STRENGTH, times (1 + bonus) for each open Beacon
 * neighbour. Closed and empty slots are 0. Beacons boost but deal nothing.
 * chargeMult: ult charge speed per slot (Beacon neighbours charge faster).
 */
export function hardpointStrengths(
  s: Readonly<GameState>,
  content: Content,
): { strength: number[]; boostedBy: number[][]; chargeMult: number[] } {
  const open = openHardpoints(s);
  const count = hardpointCount(s);
  const loadout = s.emplacements.loadout;
  const seen = new Map<EmplacementTypeId, number>();
  const base: number[] = [];
  for (let i = 0; i < count; i++) {
    const type = i < open ? (loadout[i] ?? null) : null;
    if (type === null) {
      base.push(0);
      continue;
    }
    const n = seen.get(type) ?? 0;
    seen.set(type, n + 1);
    base.push(EMPLACEMENT_COPY_STRENGTH[Math.min(n, EMPLACEMENT_COPY_STRENGTH.length - 1)]!);
  }
  const mult: number[] = base.map(() => 1);
  const chargeMult: number[] = base.map(() => 1);
  const boostedBy: number[][] = base.map(() => []);
  const beacon = defOf(content, 'beacon');
  if (beacon && loadout.includes('beacon')) {
    const e = markedEffect(beacon, markOf(s, 'beacon'));
    const bonus = e.kind === 'beacon' ? e.neighbourBonus : 0;
    const charge = e.kind === 'beacon' ? e.chargeBonus : 0;
    for (let i = 0; i < count; i++) {
      if (base[i] === 0 || loadout[i] !== 'beacon') continue;
      for (const j of neighbours(i, count)) {
        if (base[j] === 0 || loadout[j] === 'beacon' || boostedBy[j]!.includes(i)) continue;
        mult[j] = mult[j]! * (1 + bonus * base[i]!);
        chargeMult[j] = chargeMult[j]! * (1 + charge * base[i]!);
        boostedBy[j]!.push(i);
      }
    }
  }
  const strength = base.map((b, i) => b * mult[i]!);
  return { strength, boostedBy, chargeMult };
}

type EffectOf<K extends EmplacementEffect['kind']> = Extract<EmplacementEffect, { kind: K }>;

/** The content entry of a type, or undefined when content does not define it. */
const defOf = (content: Content, id: EmplacementTypeId): EmplacementDef | undefined =>
  content.emplacements.find((e) => e.id === id);

/** The passive of a type at its Mark when its kind matches, else undefined. */
function effectOf<K extends EmplacementEffect['kind']>(
  s: Readonly<GameState>,
  content: Content,
  id: EmplacementTypeId,
  kind: K,
): EffectOf<K> | undefined {
  const def = defOf(content, id);
  if (!def) return undefined;
  const e = markedEffect(def, markOf(s, id));
  return e.kind === kind ? (e as EffectOf<K>) : undefined;
}

/** The ult of a type at its Mark, or undefined when content does not define the type. */
export function ultOf(
  s: Readonly<GameState>,
  content: Content,
  id: EmplacementTypeId,
): UltDef | undefined {
  const def = defOf(content, id);
  return def ? markedUlt(def, markOf(s, id)) : undefined;
}

/**
 * Summed effective strength per type over the open ring. Copies of one type
 * add (1 + 0.7 + 0.5 ..., Beacon boosts included), so every passive below
 * scales its bonus part by this sum: a full-strength copy gives the content number.
 */
export function typeStrengths(
  s: Readonly<GameState>,
  content: Content,
): Partial<Record<EmplacementTypeId, number>> {
  const { strength } = hardpointStrengths(s, content);
  const out: Partial<Record<EmplacementTypeId, number>> = {};
  for (let i = 0; i < strength.length; i++) {
    const t = s.emplacements.loadout[i];
    if (!t || !(strength[i]! > 0)) continue;
    out[t] = (out[t] ?? 0) + strength[i]!;
  }
  return out;
}

/** Live Gatling multiplier (1 = none): x mult at rest, up to x spinMax at full spin, bonus x strength. */
function gatlingMult(s: Readonly<GameState>, content: Content, st: number): number {
  const g = effectOf(s, content, 'gatling', 'gatling');
  if (!g || !(st > 0)) return 1;
  const spin = g.spinS > 0 ? Math.min(1, Math.max(0, s.run.battery.gatlingSpinS) / g.spinS) : 1;
  const m = g.mult + (g.spinMax - g.mult) * spin;
  return 1 + (m - 1) * st;
}

/** Seconds left of a timed ult of `type` (0 = not firing). */
const ultLeft = (s: Readonly<GameState>, type: EmplacementTypeId): number =>
  Math.max(0, Number(s.run.battery.ultLeftS?.[type]) || 0);

/**
 * Mods hook: fill Mods.damage from the open ring and the timed ults firing.
 * Gatling x2 spinning to x4; Orbital x3 boss damage and overkill carry; Smelter
 * lode Dust x3 and Shards x2; Tesla Coil +1% per turret; Bullet Storm and Storm
 * Cage multiply damage; Gold Rush multiplies lode Dust and Shards. Railgun and
 * the instant ults act in the tick and in fireUlt.
 */
export function applyEmplacementMods(s: Readonly<GameState>, content: Content, m: Mods): void {
  const st = typeStrengths(s, content);
  const d = m.damage;
  for (const id of Object.keys(st) as EmplacementTypeId[]) {
    const k = st[id]!;
    const def = defOf(content, id);
    if (!def) continue;
    const e = markedEffect(def, markOf(s, id));
    switch (e.kind) {
      case 'gatling':
        d.mult *= gatlingMult(s, content, k);
        break;
      case 'orbital':
        d.bossMult *= 1 + (e.bossMult - 1) * k;
        d.overkillCarry = true;
        break;
      case 'smelter':
        d.coreDustMult *= 1 + (e.dustMult - 1) * k;
        d.shardMult *= 1 + (e.shardMult - 1) * k;
        break;
      case 'tesla':
        d.mult *= 1 + e.perTurret * Math.max(0, s.run.mines) * k;
        break;
      case 'railgun':
      case 'beacon':
        break; // Railgun slugs land in the tick; Beacon boosts inside hardpointStrengths
    }
  }
  // Timed ults: full strength while they run, whatever the slot does meanwhile.
  for (const id of ['gatling', 'smelter', 'tesla'] as const) {
    if (!(ultLeft(s, id) > 0)) continue;
    const u = ultOf(s, content, id)?.effect;
    if (!u) continue;
    if (u.kind === 'bulletStorm' || u.kind === 'stormCage') d.mult *= u.damageMult;
    else if (u.kind === 'goldRush') {
      d.coreDustMult *= u.rewardMult;
      d.shardMult *= u.rewardMult;
    }
  }
  const chevrons = ringChevrons(s);
  if (chevrons > 0) d.mult *= 1 + VETERANCY.damagePerChevron * d.chevronDamageMult * chevrons;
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
// Ult charge
// ---------------------------------------------------------------------------

/** Ult charge of a slot (0..1); 0 when the slot's type changed since it charged. */
export function slotCharge(s: Readonly<GameState>, slot: number): number {
  const b = s.run.battery;
  const type = s.emplacements.loadout[slot] ?? null;
  if (type === null || (b.ultTypes?.[slot] ?? null) !== type) return 0;
  return Math.min(1, Math.max(0, Number(b.ultCharge?.[slot]) || 0));
}

/** Write a slot's charge (and its type), keeping the arrays the ring's length. */
function setCharge(s: GameState, slot: number, charge: number): void {
  const b = s.run.battery;
  const n = hardpointCount(s);
  const ultCharge: number[] = [];
  const ultTypes: (EmplacementTypeId | null)[] = [];
  for (let i = 0; i < n; i++) {
    ultCharge.push(i === slot ? charge : slotCharge(s, i));
    ultTypes.push(s.emplacements.loadout[i] ?? null);
  }
  b.ultCharge = ultCharge;
  b.ultTypes = ultTypes;
}

/**
 * Charge every open, manned slot by dtS seconds (Beacon neighbours faster);
 * emit ult.ready when a slot fills. Used by the tick and by offline time.
 */
export function chargeUlts(s: GameState, dtS: number, ctx: SystemContext): void {
  if (!(dtS > 0)) return;
  const open = openHardpoints(s);
  const { chargeMult } = hardpointStrengths(s, ctx.content);
  const n = hardpointCount(s);
  const b = s.run.battery;
  const ultCharge: number[] = [];
  const ultTypes: (EmplacementTypeId | null)[] = [];
  let changed = (b.ultCharge?.length ?? 0) !== n;
  for (let i = 0; i < n; i++) {
    const type = s.emplacements.loadout[i] ?? null;
    const was = slotCharge(s, i);
    let c = was;
    if (type !== null && i < open && was < 1) {
      const u = ultOf(s, ctx.content, type);
      if (u && u.chargeS > 0) c = Math.min(1, was + (dtS / u.chargeS) * (chargeMult[i] ?? 1));
      if (c >= 1) ctx.events.emit('ult.ready', { slot: i, type });
    }
    ultCharge.push(c);
    ultTypes.push(type);
    if (c !== b.ultCharge?.[i] || type !== (b.ultTypes?.[i] ?? null)) changed = true;
  }
  if (!changed) return;
  b.ultCharge = ultCharge;
  b.ultTypes = ultTypes;
}

/** Seconds to a full charge at today's rate (0 when ready, null when closed or empty). */
function ultInS(
  s: Readonly<GameState>,
  content: Content,
  slot: number,
  open: boolean,
  rate: number,
): number | null {
  const type = s.emplacements.loadout[slot] ?? null;
  if (!open || type === null) return null;
  const u = ultOf(s, content, type);
  if (!u || !(u.chargeS > 0)) return null;
  return ((1 - slotCharge(s, slot)) * u.chargeS) / Math.max(1e-9, rate);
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
  const { strength, boostedBy, chargeMult } = hardpointStrengths(s, content);
  const vet = slotVeterancy(s);
  const hardpoints: HardpointView[] = hardpointOpensAt(s).map((opensAt, slot) => {
    const type = s.emplacements.loadout[slot] ?? null;
    const v = vet[slot]!;
    const isOpen = slot < open;
    const manned = isOpen && type !== null;
    const charge = manned ? slotCharge(s, slot) : 0;
    return {
      slot,
      open: isOpen,
      opensAt,
      type,
      strength: strength[slot]!,
      boostedBy: boostedBy[slot]!,
      chevrons: v.chevrons,
      vetLodes: v.lodes,
      nextChevronAt: type ? (VETERANCY.thresholds[v.chevrons] ?? null) : null,
      ultCharge: charge,
      ultReady: manned && charge >= 1,
      ultInS: ultInS(s, content, slot, isOpen, chargeMult[slot] ?? 1),
    };
  });
  const unlocked = s.emplacements.unlocked;
  const st = typeStrengths(s, content);
  const activeUlts: ActiveUltView[] = [];
  for (const type of Object.keys(s.run.battery.ultLeftS ?? {}) as EmplacementTypeId[]) {
    const leftS = ultLeft(s, type);
    const e = ultOf(s, content, type)?.effect;
    if (!(leftS > 0) || !e || !('durationS' in e)) continue;
    activeUlts.push({ type, leftS, durationS: e.durationS });
  }
  const rail = effectOf(s, content, 'railgun', 'railgun');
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
    gatlingMult: gatlingMult(s, content, st.gatling ?? 0),
    railgunInS: rail && (st.railgun ?? 0) > 0 ? Math.max(0, s.run.battery.railgunInS) : null,
    activeUlts,
  };
}

export function setHardpoint(
  s: GameState,
  slot: number,
  type: EmplacementTypeId | null,
  ctx: SystemContext,
): void {
  const count = hardpointCount(s);
  if (!Number.isInteger(slot) || slot < 0 || slot >= count)
    throw new ActionError('invalid', `no hardpoint ${slot}`);
  if (type !== null) {
    if (!defOf(ctx.content, type)) throw new ActionError('invalid', `unknown emplacement ${type}`);
    if (!s.emplacements.unlocked.includes(type))
      throw new ActionError('locked', `${type} is not unlocked`);
  }
  const loadout = [...s.emplacements.loadout];
  while (loadout.length < count) loadout.push(null);
  if (loadout[slot] === type) return;
  loadout[slot] = type;
  s.emplacements = { ...s.emplacements, loadout };
  // A new type in the slot starts its ult from empty.
  setCharge(s, slot, 0);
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

/** Start a fight on a boss depth that shows one but has not begun (damageLode does it on any hit). */
function ensureFight(s: GameState, ctx: SystemContext): void {
  const lode = s.run.lode;
  if (isBossDepth(lode.depth) && !lode.farming && lode.boss === null) damageLode(s, 1e-12, ctx);
}

/** Break the current non-boss lode outright (its full HP as damage). */
function breakCurrent(s: GameState, ctx: SystemContext): void {
  const lode = s.run.lode;
  if (lode.hp > 0) damageLode(s, lode.hp, ctx);
}

/**
 * Fire slot `slot`'s ult: open, manned and fully charged. Empties the charge.
 * Returns the type fired. Timed ults stack their time when one is running.
 */
export function fireUlt(s: GameState, slot: number, ctx: SystemContext): EmplacementTypeId {
  const count = hardpointCount(s);
  if (!Number.isInteger(slot) || slot < 0 || slot >= count)
    throw new ActionError('invalid', `no hardpoint ${slot}`);
  const type = s.emplacements.loadout[slot] ?? null;
  if (type === null || slot >= openHardpoints(s))
    throw new ActionError('locked', `hardpoint ${slot} is not open and manned`);
  const ult = ultOf(s, ctx.content, type);
  if (!ult) throw new ActionError('invalid', `unknown emplacement ${type}`);
  if (slotCharge(s, slot) < 1) throw new ActionError('not-available', `${ult.name} is charging`);
  setCharge(s, slot, 0);
  const b = s.run.battery;
  const e = ult.effect;
  const brokenBefore = s.stats.lodesBroken;
  const bossesBefore = s.stats.bossesBeaten;
  let durationS = 0;
  let colossus = 0;
  switch (e.kind) {
    case 'bulletStorm':
    case 'goldRush':
    case 'stormCage':
      durationS = e.durationS;
      b.ultLeftS = { ...b.ultLeftS, [type]: ultLeft(s, type) + e.durationS };
      break;
    case 'piercer':
      for (let i = 0; i < e.depths; i++) {
        ensureFight(s, ctx);
        const lode = s.run.lode;
        if (lode.boss) {
          damageLode(s, lode.maxHp * e.bossHpShare, ctx);
          break;
        }
        breakCurrent(s, ctx);
      }
      break;
    case 'starfall': {
      ensureFight(s, ctx);
      const lode = s.run.lode;
      if (!lode.boss && !lode.farming && e.dropMult > 1) {
        // Extra drops: the core and Shards again, (dropMult - 1) times.
        const trait = traitDef(ctx.content, lode.trait);
        const extra = e.dropMult - 1;
        ctx.addDust(s, coreDust(lode, trait, ctx.mods) * extra);
        ctx.addShards(s, breakShards(lode.depth, trait) * ctx.mods.damage.shardMult * extra);
      }
      breakCurrent(s, ctx);
      if (s.colossus.family !== null && s.colossus.hp > 0)
        colossus = colossusDamage(s, s.colossus.maxHp * e.colossusHpShare, ctx);
      break;
    }
    case 'overdrive': {
      for (let i = 0; i < count; i++) {
        if (i === slot || i >= openHardpoints(s) || !s.emplacements.loadout[i]) continue;
        const was = slotCharge(s, i);
        if (was >= 1) continue;
        const c = Math.min(1, was + e.fill);
        setCharge(s, i, c);
        if (c >= 1) ctx.events.emit('ult.ready', { slot: i, type: s.emplacements.loadout[i]! });
      }
      break;
    }
  }
  ctx.events.emit('ult.fire', {
    slot,
    type,
    durationS,
    lodes: s.stats.lodesBroken - brokenBefore,
    bossWon: s.stats.bossesBeaten > bossesBefore,
    colossus,
  });
  return type;
}

// ---------------------------------------------------------------------------
// Battery (per-run Gatling spin, Railgun slugs, ult timers)
// ---------------------------------------------------------------------------

/** Most Railgun slugs one tick may fire (long warp steps). */
const MAX_SLUGS_PER_TICK = 8;

/** Advance the Gatling spin, Railgun slugs, ult timers (Storm Cage holds the boss timer) and charges. */
export function tickBattery(s: GameState, dtS: number, ctx: SystemContext): void {
  const st = typeStrengths(s, ctx.content);
  const b = s.run.battery;
  // Gatling: spins up while it fires; a boss waiting (farming after a miss) stops it.
  const g = effectOf(s, ctx.content, 'gatling', 'gatling');
  if (g && (st.gatling ?? 0) > 0 && !s.run.lode.farming) {
    b.gatlingSpinS = Math.min(g.spinS, Math.max(0, b.gatlingSpinS) + dtS);
  } else if (b.gatlingSpinS !== 0) b.gatlingSpinS = 0;
  // Railgun: every periodS a slug removes a share of max HP (ignores traits).
  const r = effectOf(s, ctx.content, 'railgun', 'railgun');
  const k = st.railgun ?? 0;
  if (r && k > 0 && r.periodS > 0) {
    b.railgunInS = (Number.isFinite(b.railgunInS) ? b.railgunInS : r.periodS) - dtS;
    for (let n = 0; b.railgunInS <= 0 && n < MAX_SLUGS_PER_TICK; n++) {
      b.railgunInS += r.periodS;
      ensureFight(s, ctx);
      const lode = s.run.lode;
      damageLode(s, lode.maxHp * (lode.boss ? r.bossHpShare : r.hpShare) * k, ctx);
    }
    if (b.railgunInS <= 0) b.railgunInS = r.periodS;
  } else if (b.railgunInS !== 0) b.railgunInS = 0;
  // Timed ults run down; Storm Cage keeps the boss timer paused while it lasts.
  const left = b.ultLeftS ?? {};
  let next: Partial<Record<EmplacementTypeId, number>> | null = null;
  for (const type of Object.keys(left) as EmplacementTypeId[]) {
    const was = ultLeft(s, type);
    const now = Math.max(0, was - dtS);
    next ??= { ...left };
    if (now > 0) next[type] = now;
    else {
      delete next[type];
      if (was > 0) ctx.events.emit('ult.end', { type });
    }
  }
  if (next) b.ultLeftS = next;
  const cage = ultLeft(s, 'tesla');
  const fight = s.run.lode.boss;
  // pausedS is spent by the lode tick that follows; cage + dtS covers this step and leaves the rest.
  if (cage > 0 && fight) fight.pausedS = Math.max(fight.pausedS ?? 0, cage + dtS);
  chargeUlts(s, dtS, ctx);
}

/** Emit hardpoint.open for every slot the run's depth opened since the last check. */
function settleOpen(s: GameState, ctx: SystemContext): void {
  const open = openHardpoints(s);
  const b = s.run.battery;
  const seen = Math.max(0, Number(b.openSeen) || 0);
  if (open === seen) return;
  if (open > seen)
    for (let slot = seen; slot < open; slot++) ctx.events.emit('hardpoint.open', { slot });
  b.openSeen = open;
}

/** Gold Rush: every lode broken while it runs rolls packChance for a best-tier pack. */
function goldRushDrop(s: GameState, ctx: SystemContext): void {
  if (!(ultLeft(s, 'smelter') > 0)) return;
  const e = ultOf(s, ctx.content, 'smelter')?.effect;
  if (!e || e.kind !== 'goldRush' || !(e.packChance > 0)) return;
  const hit = ctx.withRng(s, (rng) => rng.next() < e.packChance);
  if (!hit) return;
  ctx.grantPacks(s, [
    { tier: bestDustTier(s, ctx.content), seal: null, family: null, source: 'ult' },
  ]);
}

export const emplacementsSystem: EngineSystem = {
  id: 'emplacements',
  mods: applyEmplacementMods,
  tick(s, dtS, ctx) {
    syncHardpoints(s, ctx.content);
    settleOpen(s, ctx);
    tickBattery(s, dtS, ctx);
    tickVeterancy(s, ctx.mods.damage.chevronRateMult);
    settleUnlocks(s, ctx);
  },
  lodeBroken(s, info, ctx) {
    if (!info.farming) goldRushDrop(s, ctx);
  },
  refine(s, ctx) {
    s.run.battery.openSeen = openHardpoints(s);
    settleUnlocks(s, ctx);
  },
  action(s, a, ctx) {
    syncHardpoints(s, ctx.content);
    // Away time charges ults like play time (capped at one charge each).
    if (a.type === 'collectOffline') chargeUlts(s, a.elapsedS, ctx);
    settleOpen(s, ctx);
    settleUnlocks(s, ctx);
  },
};

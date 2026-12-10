/**
 * Emplacements (Phase 2, expansion plan feature 11). Owned by Y1.
 *
 * Six hardpoints ring the gem. Slot i opens when the run owns
 * HARDPOINT_OPEN_AT[i] turrets (the first six Seams). The loadout and the
 * unlocked types persist through Refine; the battery state (Gatling ramp,
 * Prism Lance stacks) resets with the run.
 *
 * Contract (Y0): the view below is real so the UI can render against fixtures.
 * Y1 implements the mods hook (fill m.damage from the open loadout: lode.ts
 * already applies every DamageMods field), the tick hook (Gatling ramp, reset
 * when stats.lodesBroken moves off battery.gatlingLode; Prism Lance stacks),
 * unlock checks (emit emplacement.unlocked), hardpoint.open on buyMine, and the
 * two actions.
 */
import type { Content, EmplacementTypeId } from '@facet/content';
import { EMPLACEMENT_COPY_STRENGTH, HARDPOINT_COUNT, HARDPOINT_OPEN_AT } from '@facet/content';
import type { Mods } from '../economy';
import { NotImplementedError } from '../errors';
import type { EmplacementView, GameState, HardpointView } from '../types';
import type { EngineSystem, SystemContext } from './types';

const OWNER = 'Y1 emplacements engine';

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

/** Derived.emplacements. Y1 fills locked progress and the live battery numbers. */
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
  return {
    hardpoints,
    openCount: open,
    unlocked: [...unlocked],
    locked: content.emplacements
      .filter((e) => !unlocked.includes(e.id))
      .map((e) => ({ id: e.id, progress: 0, buyable: false })),
    gatlingBonus: 0,
    lanceStacks: s.run.battery.lanceStacks,
  };
}

export function setHardpoint(
  _s: GameState,
  _slot: number,
  _type: EmplacementTypeId | null,
  _ctx: SystemContext,
): void {
  throw new NotImplementedError('setHardpoint', OWNER);
}

export function unlockEmplacement(
  _s: GameState,
  _id: EmplacementTypeId,
  _ctx: SystemContext,
): void {
  throw new NotImplementedError('unlockEmplacement', OWNER);
}

export const emplacementsSystem: EngineSystem = {
  id: 'emplacements',
};

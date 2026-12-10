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
 * T2 adds: buyMark (Shards, emit mark.bought, Mark III pack and Mark V Key
 * rewards, stats.marksBought), Mark-scaled numbers and the Gatling, Mortar,
 * Resonator and Prism Lance behaviours in systems/emplacements.ts, and the
 * Lancer and Prospector fields in this file's `mods` hook.
 */
import type { Content, EmplacementTypeId } from '@facet/content';
import { EMPLACEMENT_TYPES, MARK_COSTS, MARK_MAX } from '@facet/content';
import { NotImplementedError } from '../errors';
import type { ArmoryView, GameState } from '../types';
import type { EngineSystem, SystemContext } from './types';

/** Mark of a type in a save (1 when absent). */
export const markOf = (s: Readonly<GameState>, type: EmplacementTypeId): number =>
  s.armory.marks[type] ?? 1;

/** Shards to buy Mark `mark` (2..MARK_MAX); null past the top. */
export const markCost = (mark: number): number | null =>
  mark >= 2 && mark <= MARK_MAX ? (MARK_COSTS[mark] ?? null) : null;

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

/** Buy the next Mark of a type. */
export function buyMark(_s: GameState, _type: EmplacementTypeId, _ctx: SystemContext): void {
  throw new NotImplementedError('buyMark', 'T2 Armory engine');
}

export const armorySystem: EngineSystem = {
  id: 'armory',
};
